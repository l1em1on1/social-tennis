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
/// Whoever runs a Social asks its members who can play one of its weeks, while it's open for replies: those its limits
/// let reply, or its invitations, who haven't, or said Maybe (<see cref="SocialPlayersWanted"/>). Nobody In or Out
/// hears, and nothing calls by itself.
/// </summary>
/// <remarks>
/// Replies closed: the 409s of <see cref="ReplyToSocialSession"/>. Called in the last
/// <see cref="SocialSession.HoursBetweenCalls"/> hours, by anyone: 409 <c>called-lately</c>, so a second tap, or a second
/// manager, tells nobody twice. A week called for has been told of, so its opening isn't news any more
/// (<see cref="WeekOpening"/>).
/// </remarks>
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
}
