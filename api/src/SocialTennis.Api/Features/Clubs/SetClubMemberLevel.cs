using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Clubs.Contracts;

namespace SocialTennis.Api.Features.Clubs;

/// <summary>
/// Each Club sets its own. A change is recorded with its time (<see cref="LevelChange"/>), since the worked-out Ratings
/// start at the Level they had when they first played. With no results counted yet the stored Ratings move to the new
/// start at once, so a draw before the next replay sees it. With some, they're left alone.
/// </summary>
public static class SetClubMemberLevel
{
    public static async Task<Results<NoContent, NotFound>> HandleAsync(
        Guid clubId,
        Guid playerId,
        SetClubMemberLevelRequest request,
        TennisDbContext db,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        // A Player who isn't in the Club, or left it meanwhile, is a 404, not a Level for nobody.
        if (await MembershipLock.ReadAsync(db, clubId, playerId, cancellationToken) is not { } membership)
        {
            return TypedResults.NotFound();
        }

        if (membership.Level == request.Level)
        {
            return TypedResults.NoContent();
        }

        if (membership.DoublesRating is not null && membership.DoublesResults == 0 && membership.SinglesResults is null or 0)
        {
            membership.DoublesRating = membership.SinglesRating = RatingScale.StartOf(request.Level);
        }

        membership.Level = request.Level;
        db.LevelChanges.Add(new LevelChange { PlayerId = playerId, ClubId = clubId, Level = request.Level, ChangedAt = clock.GetUtcNow() });
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
