using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Membership;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// Nothing calls by itself. A week called for has been told of, so its opening isn't news any more
/// (<see cref="WeekOpening"/>).
/// </summary>
public static class CallForPlayers
{
    public static async Task<Results<NoContent, NotFound, ProblemHttpResult>> HandleAsync(
        Guid socialId,
        DateOnly date,
        ClaimsPrincipal user,
        TennisDbContext db,
        Notifier notifier,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        await using var transaction = await SocialLock.BeginAsync(db, socialId, cancellationToken);
        var now = clock.GetUtcNow();
        if (await SocialSchedule.LoadAsync(db, socialId, WeekRows.Around(now, date), cancellationToken) is not { } schedule
            || schedule.Weeks.Week(date, now) is not { } week)
        {
            return TypedResults.NotFound();
        }

        if (schedule.RepliesClosed(week) is { } closed)
        {
            return closed;
        }

        if (week.CalledLately)
        {
            return Refusals.Conflict(RefusalCode.CalledLately, "Members were asked in the last few hours. Give them time to answer.");
        }

        if (!await HasRoomAsync(db, socialId, week, cancellationToken))
        {
            return Refusals.Conflict(RefusalCode.WeekFull, "This week has all the players it needs.");
        }

        schedule.KeepOpen(db, now);
        var row = await SocialSchedule.RowAsync(db, socialId, date, cancellationToken);
        row.CalledAt = now;
        row.OpeningToldAt ??= now;
        var answered = db.SocialReplies.Where(r => r.SocialId == socialId && r.Date == date && r.Answer != SocialAnswer.Maybe);
        var toTell = await WeekOpening.PlayersForAsync(
            db, schedule.Social, ClubMembers.Active(db).Where(m => !answered.Any(r => r.PlayerId == m.PlayerId)), cancellationToken);
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        notifier.Raise(
            new SocialPlayersWanted(socialId, date), NotificationAudience.HoldersOf(toTell, schedule.Social.ClubId, user.UserId()));
        return TypedResults.NoContent();
    }

    /// <summary>
    /// The web shows the button by the same rule (needsPlayers, web/src/components/social-call.tsx).
    /// </summary>
    private static async Task<bool> HasRoomAsync(TennisDbContext db, Guid socialId, SocialWeek week, CancellationToken cancellationToken)
    {
        var ticks = await db.SocialReplies
            .Where(r => r.SocialId == socialId && r.Date == week.Date && r.Answer == SocialAnswer.In)
            .Select(r => r.HappyToPlaySingles)
            .ToListAsync(cancellationToken);
        var filled = SocialPlaces.Of(week.Settings.Singles, week.Courts.Count, ticks);
        return filled.DoublesCourts + filled.SinglesCourts < week.Courts.Count
            || ticks.Count < await db.SocialDrawPlaces.CountAsync(p => p.SocialId == socialId && p.Date == week.Date, cancellationToken);
    }
}
