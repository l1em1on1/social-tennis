using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Membership;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Socials;

/// <summary>Once for each week, by <see cref="SocialSession.OpeningToldAt"/>. Under the Social's lock.</summary>
internal static class WeekOpening
{
    public static Task<IReadOnlyList<Guid>> PlayersToTellAsync(
        TennisDbContext db, Social social, DateOnly date, CancellationToken cancellationToken)
    {
        var replies = db.SocialReplies.Where(r => r.SocialId == social.Id && r.Date == date);
        return PlayersForAsync(
            db, social, ClubMembers.Active(db).Where(m => !replies.Any(r => r.PlayerId == m.PlayerId)), cancellationToken);
    }

    public static async Task<IReadOnlyList<Guid>> PlayersForAsync(
        TennisDbContext db, Social social, IQueryable<ClubMembership> of, CancellationToken cancellationToken)
    {
        var members = await of
            .Where(m => m.ClubId == social.ClubId)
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

    /// <summary>Raise it once the week is marked told, and that's committed.</summary>
    public static void Raise(Notifier notifier, Social social, DateOnly date, IReadOnlyList<Guid> playerIds, Guid? openedBy) =>
        notifier.Raise(new SocialWeekOpened(social.Id, date), NotificationAudience.HoldersOf(playerIds, social.ClubId, openedBy));
}
