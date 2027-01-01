using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Membership;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Socials;

/// <summary>Whom a week opening is news to, those who haven't answered it.</summary>
internal sealed record WeekOpeningNews(DateOnly Date, IReadOnlyList<Guid> PlayerIds, bool Announces);

/// <summary>Once for each week, by <see cref="SocialSession.OpeningToldAt"/>. Under the Social's lock.</summary>
internal static class WeekOpening
{
    /// <summary>
    /// Followers. The first one of a Social that's not invitation only announces it, so goes to everyone it's for who
    /// hasn't unfollowed, and marks that for the caller to save.
    /// </summary>
    public static async Task<WeekOpeningNews> NewsAsync(
        TennisDbContext db, Social social, DateOnly date, DateTimeOffset now, CancellationToken cancellationToken)
    {
        var announces = Announce(social, now);
        var unanswered = await UnansweredAsync(db, social, date, cancellationToken);
        return new WeekOpeningNews(date, Ids(unanswered.Where(p => announces ? p.Following != false : p.Following == true)), announces);
    }

    /// <summary>
    /// Whoever runs the Social waits for everyone invited to an invitation-only one, and for the followers of any other.
    /// </summary>
    public static async Task<IReadOnlyList<Guid>> WaitedForAsync(
        TennisDbContext db, Social social, DateOnly date, CancellationToken cancellationToken) =>
        Ids((await UnansweredAsync(db, social, date, cancellationToken)).Where(p => social.InvitationOnly || p.Following == true));

    /// <summary>
    /// Everyone it's for who isn't In or Out and hasn't unfollowed. It doesn't stand in for the announcement, which says how to
    /// follow.
    /// </summary>
    public static async Task<IReadOnlyList<Guid>> PlayersToCallAsync(
        TennisDbContext db, Social social, DateOnly date, CancellationToken cancellationToken)
    {
        var answered = db.SocialReplies.Where(r => r.SocialId == social.Id && r.Date == date && r.Answer != SocialAnswer.Maybe);
        var toCall = await PlayersForAsync(
            db, social, ClubMembers.Active(db).Where(m => !answered.Any(r => r.PlayerId == m.PlayerId)), cancellationToken);
        return Ids(toCall.Where(p => p.Following != false));
    }

    /// <summary>Raise it once the week is marked told, and that's committed.</summary>
    public static void Raise(Notifier notifier, Social social, WeekOpeningNews news, Guid? openedBy) =>
        notifier.Raise(
            new SocialWeekOpened(social.Id, news.Date, news.Announces), NotificationAudience.HoldersOf(news.PlayerIds, social.ClubId, openedBy, asManager: true));

    private static bool Announce(Social social, DateTimeOffset now)
    {
        if (social.InvitationOnly || social.AnnouncedAt is not null)
        {
            return false;
        }

        social.AnnouncedAt = now;
        return true;
    }

    private static Task<IReadOnlyList<SuitedPlayer>> UnansweredAsync(
        TennisDbContext db, Social social, DateOnly date, CancellationToken cancellationToken)
    {
        var replies = db.SocialReplies.Where(r => r.SocialId == social.Id && r.Date == date);
        return PlayersForAsync(
            db, social, ClubMembers.Active(db).Where(m => !replies.Any(r => r.PlayerId == m.PlayerId)), cancellationToken);
    }

    private static async Task<IReadOnlyList<SuitedPlayer>> PlayersForAsync(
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
                Following = db.SocialFollows
                    .Where(f => f.SocialId == social.Id && f.PlayerId == m.PlayerId)
                    .Select(f => (bool?)f.Following)
                    .SingleOrDefault(),
            })
            .ToListAsync(cancellationToken);
        return [.. members.Where(m => social.KeepsOut(m.Level, m.Gender, m.Invited) is null).Select(m => new SuitedPlayer(m.PlayerId, m.Following))];
    }

    private static IReadOnlyList<Guid> Ids(IEnumerable<SuitedPlayer> players) => [.. players.Select(p => p.PlayerId)];

    /// <summary>Following is null for one who has never followed or unfollowed.</summary>
    private sealed record SuitedPlayer(Guid PlayerId, bool? Following);
}
