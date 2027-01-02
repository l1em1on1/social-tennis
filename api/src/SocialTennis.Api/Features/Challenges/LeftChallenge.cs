using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Challenges;

/// <summary>What a Player leaving a Club, or their account going, cancels.</summary>
internal sealed record LeftChallenge(Guid Id, Guid ClubId, IReadOnlyList<Guid> PlayerIds)
{
    /// <summary>
    /// Call it holding the holder's admission lock, which making a Challenge takes for each Player in it, so none is made
    /// meanwhile. In every Club when none is given.
    /// </summary>
    public static async Task<IReadOnlyList<LeftChallenge>> CancelAsync(
        TennisDbContext db, IReadOnlyCollection<Guid> playerIds, Guid? clubId, DateTimeOffset now, CancellationToken cancellationToken)
    {
        var ids = await ChallengeQueries.StillToPlay(db, now)
            .Where(c => (clubId == null || c.ClubId == clubId) && c.Players.Any(p => playerIds.Contains(p.PlayerId)))
            .Select(c => c.Id)
            .OrderBy(id => id)
            .ToListAsync(cancellationToken);
        foreach (var id in ids)
        {
            await ChallengeLock.TakeAsync(db, id, cancellationToken);
        }

        // One may have ended while this waited for its lock.
        var left = await ChallengeQueries.StillToPlay(db, now)
            .Where(c => ids.Contains(c.Id))
            .Select(c => new LeftChallenge(c.Id, c.ClubId, c.Players.Select(p => p.PlayerId).ToList()))
            .ToListAsync(cancellationToken);
        var cancelled = left.Select(c => c.Id).ToList();
        await db.Challenges
            .Where(c => cancelled.Contains(c.Id))
            .ExecuteUpdateAsync(
                set => set.SetProperty(c => c.Ending, ChallengeEnding.Cancelled).SetProperty(c => c.EndedAt, now), cancellationToken);
        await db.UserNotifications
            .Where(n => n.ChallengeId != null && cancelled.Contains(n.ChallengeId.Value))
            .ExecuteDeleteAsync(cancellationToken);
        return left;
    }

    /// <summary>After the commit.</summary>
    public static void Raise(Notifier notifier, IEnumerable<LeftChallenge> left, Guid? byUserId)
    {
        foreach (var (id, clubId, playerIds) in left)
        {
            notifier.Raise(new ChallengeCancelled(id), NotificationAudience.HoldersOf(playerIds, clubId, byUserId));
        }
    }
}
