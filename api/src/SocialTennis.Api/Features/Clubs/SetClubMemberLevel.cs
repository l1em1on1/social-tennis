using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Clubs.Contracts;

namespace SocialTennis.Api.Features.Clubs;

/// <summary>
/// A Club's manager gives a Player a Level in that Club, or takes it away: the club's grouping, 1 to
/// 5 with 5 the strongest, which says who its Socials are for, and where their Rating starts. For a member or someone
/// asking to join; each Club sets its own, so this leaves the Player's Level in any other Club alone. The holder sees
/// it, and doesn't set it.
/// </summary>
/// <remarks>
/// A change is recorded with its time (<see cref="LevelChange"/>), since the worked-out Rating applies each Level from
/// when it was given. It fits the stored Rating at once too, and their rating in each of the
/// Club's Socials (<see cref="SocialRating"/>), as the nightly run will (<see cref="RatingFormula.Fit"/>), so a draw
/// before then sees it; one not worked out yet stays so. The same Level again changes nothing, so it records nothing.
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
        // The Level, the ratings fitted to it and its record together.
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
            membership.WorkedOutRating = RatingReplay.Stored(RatingFormula.Main.Fit(worked, membership.Level, request.Level));
        }

        await FitSocialRatingsAsync(db, membership, request.Level, cancellationToken);
        membership.Level = request.Level;
        db.LevelChanges.Add(new LevelChange { PlayerId = playerId, ClubId = clubId, Level = request.Level, ChangedAt = clock.GetUtcNow() });
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }

    /// <summary>
    /// Fits the member's rating in each Social to the new Level. Each an update of its own, so one deleted meanwhile
    /// with its Social is simply not there; the membership's lock keeps the nightly run out.
    /// </summary>
    private static async Task FitSocialRatingsAsync(
        TennisDbContext db, ClubMembership membership, int? level, CancellationToken cancellationToken)
    {
        var ratings = db.SocialRatings.Where(r => r.ClubId == membership.ClubId && r.PlayerId == membership.PlayerId);
        foreach (var own in await ratings.Select(r => new { r.SocialId, r.Rating }).ToListAsync(cancellationToken))
        {
            var fitted = RatingReplay.Stored(RatingFormula.Social.Fit(own.Rating, membership.Level, level));
            await ratings
                .Where(r => r.SocialId == own.SocialId)
                .ExecuteUpdateAsync(set => set.SetProperty(r => r.Rating, fitted), cancellationToken);
        }
    }
}
