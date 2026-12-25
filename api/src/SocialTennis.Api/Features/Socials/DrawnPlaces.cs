using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// Who had a place in the draws of a Social's weeks before a change, and who was waiting. What that change makes untrue is
/// taken back, and those it gives a place, or puts back on the waiting list, are told (<see cref="SocialPlaceGiven"/>,
/// <see cref="SocialPlaceLost"/>). Nobody has a place until there's a draw, so a list before one tells nobody.
/// </summary>
/// <remarks>
/// Every change that can take a name out of a draw, or put one in, takes one of these before it saves anything. Making the draw,
/// giving a place and ordering the list commit through it. The others only empty places, so they only take back.
/// </remarks>
internal sealed class DrawnPlaces
{
    private readonly TennisDbContext db;
    private readonly SocialSchedule schedule;
    private readonly DateTimeOffset now;
    private readonly Dictionary<(DateOnly Date, Guid PlayerId), bool> before;

    private DrawnPlaces(TennisDbContext db, SocialSchedule schedule, DateTimeOffset now, Dictionary<(DateOnly, Guid), bool> before)
    {
        this.db = db;
        this.schedule = schedule;
        this.now = now;
        this.before = before;
    }

    /// <summary>As they stand, under the Social's lock.</summary>
    public static async Task<DrawnPlaces> BeforeAsync(
        TennisDbContext db, SocialSchedule schedule, DateTimeOffset now, CancellationToken cancellationToken) =>
        new(db, schedule, now, await ReadAsync(db, schedule, now, cancellationToken));

    /// <summary>
    /// The Players In on each drawn week that's open or being played, and whether each has a place in its draw or is
    /// waiting. None once every round has a score: a round keeps who played it, so a place given then has no game in it.
    /// Read from the database, so a change is saved first.
    /// </summary>
    public static Task<Dictionary<(DateOnly Date, Guid PlayerId), bool>> ReadAsync(
        TennisDbContext db, SocialSchedule schedule, DateTimeOffset now, CancellationToken cancellationToken)
    {
        var socialId = schedule.Social.Id;
        List<DateOnly> dates =
        [
            .. schedule.Weeks.Upcoming(now)
                .Where(w => w.Status is SocialSessionStatus.Open or SocialSessionStatus.Started)
                .Select(w => w.Date),
        ];
        return db.SocialReplies
            .Where(r => r.SocialId == socialId && dates.Contains(r.Date) && r.Answer == SocialAnswer.In && r.PlayerId != null)
            // By how many rounds are kept, not the last one: they can be scored in any order.
            .Where(r => db.SocialDraws.Any(d => d.SocialId == r.SocialId && d.Date == r.Date
                && d.Rounds > db.SocialRoundPlaces
                    .Where(k => k.SocialId == r.SocialId && k.Date == r.Date)
                    .Select(k => k.Round)
                    .Distinct()
                    .Count()))
            .Select(r => new { r.Date, PlayerId = r.PlayerId!.Value, HasPlace = db.SocialDrawPlaces.Any(p => p.EntryId == r.Id) })
            .ToDictionaryAsync(r => (r.Date, r.PlayerId), r => r.HasPlace, cancellationToken);
    }

    /// <summary>
    /// Once the change is saved: takes back what it makes untrue, commits, and tells each User holding a Player it gave
    /// a place, once a week for all of theirs, and likewise those whose Players lost theirs and are still In.
    /// </summary>
    public async Task CommitAsync(IDbContextTransaction transaction, Notifier notifier, ClaimsPrincipal user, CancellationToken cancellationToken)
    {
        var after = await TakeBackAsync(cancellationToken);
        var lost = after.Where(p => !p.Value && HadPlace(p.Key)).Select(p => p.Key).ToList();
        var given = after.Where(p => p.Value && !HadPlace(p.Key)).Select(p => p.Key).ToList();
        var players = lost.Concat(given).Select(p => p.PlayerId).Distinct().ToList();
        var holders = players.Count == 0
            ? []
            : await db.Players
                .Where(p => players.Contains(p.Id) && p.UserId != null)
                .ToDictionaryAsync(p => p.Id, p => p.UserId!.Value, cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        // The place given last: where a User has one of each, the bell keeps the one that brings them to a game.
        Tell(lost, (date, held) => new SocialPlaceLost(schedule.Social.Id, date, held));
        Tell(given, (date, held) => new SocialPlaceGiven(schedule.Social.Id, date, held));

        bool HadPlace((DateOnly, Guid) player) => before.GetValueOrDefault(player);

        void Tell(List<(DateOnly Date, Guid PlayerId)> moved, Func<DateOnly, IReadOnlyList<Guid>, Notification> news)
        {
            foreach (var held in moved.Where(p => holders.ContainsKey(p.PlayerId)).GroupBy(p => (p.Date, UserId: holders[p.PlayerId])))
            {
                List<Guid> theirs = [.. held.Select(p => p.PlayerId)];
                notifier.Raise(news(held.Key.Date, theirs), NotificationAudience.HoldersOf(theirs, schedule.Social.ClubId, user.UserId()));
            }
        }
    }

    /// <summary>
    /// Once the change is saved: the news of a place goes when anyone it names isn't where it said any more, whether
    /// they've lost it, been given one, or left. The User who made the change hears nothing new, so nothing would replace theirs.
    /// </summary>
    /// <returns>Who has a place now, and who is waiting (<see cref="ReadAsync"/>).</returns>
    public async Task<Dictionary<(DateOnly Date, Guid PlayerId), bool>> TakeBackAsync(CancellationToken cancellationToken)
    {
        var after = await ReadAsync(db, schedule, now, cancellationToken);
        var moved = before.Keys.Union(after.Keys)
            .Where(player => !before.TryGetValue(player, out var had) || !after.TryGetValue(player, out var has) || had != has)
            .ToLookup(player => player.Date, player => player.PlayerId);
        foreach (var week in moved)
        {
            List<Guid> playerIds = [.. week];
            await db.UserNotifications
                .Where(n => n.SocialId == schedule.Social.Id && n.WeekDate == week.Key && n.PlacePlayerIds!.Any(id => playerIds.Contains(id)))
                .ExecuteDeleteAsync(cancellationToken);
        }

        return after;
    }
}
