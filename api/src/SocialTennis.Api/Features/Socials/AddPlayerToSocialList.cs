using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Membership;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// Its manager adds a member's Player to a week's list, skipping the Social's limits: In, at the end, as if they
/// had replied then. One In already keeps their place; a Maybe or an Out is In now. While the week is open, and on the
/// night too, until it ends (<see cref="SocialSchedule.ListClosed"/>). On an invitation-only Social, one not invited is
/// invited too, and told, as <see cref="InviteToSocial"/> does (CONTEXT.md, Social): they see the whole Social, as
/// anyone invited does. A Player who isn't a member of the Social's Club is a 404.
/// </summary>
public static class AddPlayerToSocialList
{
    public static async Task<Results<NoContent, NotFound, ProblemHttpResult>> HandleAsync(
        Guid socialId,
        DateOnly date,
        Guid playerId,
        ClaimsPrincipal user,
        TennisDbContext db,
        Notifier notifier,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        await using var transaction = await SocialLock.BeginForPlayerAsync(db, socialId, playerId, cancellationToken);
        var now = clock.GetUtcNow();
        var schedule = await SocialSchedule.LoadAsync(db, socialId, WeekRows.Around(now, date), cancellationToken);
        if (schedule is null
            || !await ClubMembers.Active(db).AnyAsync(m => m.PlayerId == playerId && m.ClubId == schedule.Social.ClubId, cancellationToken)
            || schedule.Weeks.Week(date, now) is not { } week)
        {
            return TypedResults.NotFound();
        }

        if (schedule.ListClosed(week) is { } closed)
        {
            return closed;
        }

        schedule.KeepOpen(db, now);
        await SocialSchedule.RowAsync(db, socialId, date, cancellationToken);
        var reply = await SocialList.ReplyOfAsync(db, socialId, date, playerId, cancellationToken);
        await SocialList.AnswerAsync(db, socialId, date, playerId, reply, SocialAnswer.In, now, cancellationToken);
        var invited = schedule.Social.InvitationOnly && await InviteToSocial.AddAsync(db, socialId, playerId, now, cancellationToken);
        await db.SaveChangesAsync(cancellationToken);
        await SocialDrawing.FollowAsync(db, socialId, date, cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        if (invited)
        {
            InviteToSocial.Tell(notifier, user, socialId, playerId, schedule.Social.ClubId);
        }

        return TypedResults.NoContent();
    }
}
