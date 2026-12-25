using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Membership;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// Telling members a week of a Social is open for replies (<see cref="SocialWeekOpened"/>), once for each week: its row
/// says when they were (<see cref="SocialSession.OpeningToldAt"/>). Both under the Social's lock.
/// </summary>
internal static class WeekOpening
{
    /// <summary>
    /// The Players this week is for who haven't answered it: the Club's members the Social's limits let reply, or, while
    /// it's invitation only, those invited. Someone who has answered knows it's open.
    /// </summary>
    public static async Task<IReadOnlyList<Guid>> PlayersToTellAsync(
        TennisDbContext db, Social social, DateOnly date, CancellationToken cancellationToken)
    {
        var members = await ClubMembers.Active(db)
            .Where(m => m.ClubId == social.ClubId
                && !db.SocialReplies.Any(r => r.SocialId == social.Id && r.Date == date && r.PlayerId == m.PlayerId))
            .Select(m => new
            {
                m.PlayerId,
                m.Level,
                m.Player.Gender,
                Invited = db.SocialInvitations.Any(i => i.SocialId == social.Id && i.PlayerId == m.PlayerId),
            })
            .ToListAsync(cancellationToken);
        return [.. members.Where(m => social.KeepsOut(m.Level, m.Gender, m.Invited) is null).Select(m => m.PlayerId)];
    }

    /// <summary>Once the week is marked told and committed: tells whoever holds these Players, but whoever opened it.</summary>
    public static void Raise(Notifier notifier, Social social, DateOnly date, IReadOnlyList<Guid> playerIds, Guid? openedBy) =>
        notifier.Raise(new SocialWeekOpened(social.Id, date), NotificationAudience.HoldersOf(playerIds, social.ClubId, openedBy));
}
