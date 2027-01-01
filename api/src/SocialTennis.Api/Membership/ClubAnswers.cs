using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Membership;

/// <summary>
/// Every way in lets in all that User's Players who wait there (<see cref="ClubAdmission"/>), so take who waits first,
/// and tell of them once it's committed.
/// </summary>
internal static class ClubAnswers
{
    /// <summary>Call it holding <see cref="ClubAdmission.LockEmailAsync"/>.</summary>
    public static async Task<IReadOnlyList<Guid>> WaitingAsync(
        TennisDbContext db, string normalizedEmail, Guid clubId, CancellationToken cancellationToken) =>
        await db.ClubMemberships
            .Where(m => m.ClubId == clubId && m.Status == ClubMembershipStatus.Pending
                && m.Player.User != null && m.Player.User.Email == normalizedEmail)
            .Select(m => m.PlayerId)
            .ToListAsync(cancellationToken);

    /// <summary>One for each Player: a parent with two children waiting hears of both.</summary>
    public static void RaiseLetIn(Notifier notifier, Guid clubId, IReadOnlyList<Guid> playerIds, Guid letInBy)
    {
        foreach (var playerId in playerIds)
        {
            notifier.Raise(new ClubJoinAnswered(clubId, playerId, LetIn: true), NotificationAudience.HoldersOf([playerId], clubId, letInBy, asManager: true));
        }
    }
}
