using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// Its manager takes anyone off a week's list: a Player, In or Maybe, or a guest. The rest keep their order, so
/// before a draw the next one waiting moves up, and after one their place in it is empty. A Player taken off has no reply, and may reply again, at the end, while the week takes
/// replies; on the night only a manager puts them back. While the week is open, and on the night too, until it ends
/// (<see cref="SocialSchedule.ListClosed"/>). The Player taken off is told
/// (<see cref="SocialListTakenOff"/>). One not there changes nothing.
/// </summary>
public static class RemoveFromSocialList
{
    public static async Task<Results<NoContent, NotFound, ProblemHttpResult>> HandleAsync(
        Guid socialId,
        DateOnly date,
        Guid entryId,
        ClaimsPrincipal user,
        TennisDbContext db,
        Notifier notifier,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        await using var transaction = await SocialLock.BeginAsync(db, socialId, cancellationToken);
        var now = clock.GetUtcNow();
        var schedule = await SocialSchedule.LoadAsync(db, socialId, WeekRows.Around(now, date), cancellationToken);
        if (schedule?.Weeks.Week(date, now) is not { } week)
        {
            return TypedResults.NotFound();
        }

        if (schedule.ListClosed(week) is { } closed)
        {
            return closed;
        }

        var gaps = await SocialGaps.BeforeAsync(db, schedule, now, cancellationToken);
        var places = await DrawnPlaces.BeforeAsync(db, schedule, now, cancellationToken);
        schedule.KeepOpen(db, now);
        var entry = await db.SocialReplies.SingleOrDefaultAsync(r => r.Id == entryId && r.SocialId == socialId && r.Date == date, cancellationToken);
        if (entry is not null)
        {
            db.SocialReplies.Remove(entry);
        }

        await db.SaveChangesAsync(cancellationToken);
        await SocialDrawing.FollowAsync(db, socialId, date, cancellationToken);
        await places.TakeBackAsync(cancellationToken);
        var made = await gaps.MadeAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        SocialGaps.Raise(notifier, made, schedule.Social.ClubId, user.UserId());
        if (entry is { PlayerId: { } playerId } and not { Answer: SocialAnswer.Out })
        {
            notifier.Raise(
                new SocialListTakenOff(socialId, date, playerId),
                NotificationAudience.HoldersOf([playerId], schedule.Social.ClubId, user.UserId()));
        }

        return TypedResults.NoContent();
    }
}
