using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Clubs.Contracts;

namespace SocialTennis.Api.Features.Clubs;

/// <summary>
/// A Club's manager gives a Player a Level in that Club, or takes it away (ADR-0038): the club's grouping, 1 to
/// 5 with 5 the strongest, which says who its Socials are for, and where their Rating starts. For a member or someone
/// asking to join; each Club sets its own, so this leaves the Player's Level in any other Club alone. The holder sees
/// it, and doesn't set it.
/// </summary>
/// <remarks>
/// A change is recorded with its time (<see cref="LevelChange"/>), since the worked-out Rating applies each Level from
/// when it was given (ADR-0044). It fits the stored Rating at once too, as the nightly run will
/// (<see cref="RatingReplay.Fit"/>), so a draw before then sees it; one not worked out yet stays so. The same Level again
/// changes nothing, so it records nothing.
/// </remarks>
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
        // The Level, the Rating fitted to it and its record together.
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

        if (membership.WorkedOutRating is { } worked)
        {
            membership.WorkedOutRating = RatingReplay.Stored(RatingReplay.Fit(worked, membership.Level, request.Level));
        }

        membership.Level = request.Level;
        db.LevelChanges.Add(new LevelChange { PlayerId = playerId, ClubId = clubId, Level = request.Level, ChangedAt = clock.GetUtcNow() });
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
