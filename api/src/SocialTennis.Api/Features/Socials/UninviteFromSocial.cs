using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// Its managers take a Player off the Social's invitations. While it's invitation only, their replies go from its
/// weeks that haven't started, as a manager's taking off does, and they no longer see it; the weeks that have started
/// keep what they had. They aren't told, but those who run it hear of a
/// gap it leaves (<see cref="SocialGaps"/>). One not invited changes nothing.
/// </summary>
public static class UninviteFromSocial
{
    public static async Task<Results<NoContent, NotFound>> HandleAsync(
        Guid socialId,
        Guid playerId,
        ClaimsPrincipal user,
        TennisDbContext db,
        Notifier notifier,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        await using var transaction = await SocialLock.BeginAsync(db, socialId, cancellationToken);
        var now = clock.GetUtcNow();
        var schedule = await SocialSchedule.LoadAsync(db, socialId, WeekRows.Around(now), cancellationToken);
        if (schedule is null)
        {
            return TypedResults.NotFound();
        }

        var taken = await db.SocialInvitations.Where(i => i.SocialId == socialId && i.PlayerId == playerId).ExecuteDeleteAsync(cancellationToken);
        IReadOnlyList<SocialGap> made = [];
        if (taken > 0 && schedule.Social.InvitationOnly)
        {
            var gaps = await SocialGaps.BeforeAsync(db, schedule, now, cancellationToken);
            var places = await DrawnPlaces.BeforeAsync(db, schedule, now, cancellationToken);
            schedule.KeepOpen(db, now);
            await SocialInvitations.TakeOffUninvitedAsync(db, schedule, now, playerId, cancellationToken);
            await places.TakeBackAsync(cancellationToken);
            made = await gaps.MadeAsync(cancellationToken);
        }

        await transaction.CommitAsync(cancellationToken);
        SocialGaps.Raise(notifier, made, schedule.Social.ClubId, user.UserId());
        return TypedResults.NoContent();
    }
}
