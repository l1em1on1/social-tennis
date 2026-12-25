using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;
using SocialTennis.Api.Membership;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// A Player replies In, Maybe or Out to a week of a Social (CONTEXT.md RSVP), while it's open, until it starts,
/// and changes the reply as often as they like. Each Player of a User replies for themselves, and each week starts with
/// none. A new answer goes to the end of the week's order; the same answer again keeps its place.
/// </summary>
/// <remarks>
/// <list type="bullet">
/// <item>A Player the signed-in User doesn't hold, or one not a member of the Social's Club: 404, as is a date that
/// isn't one of its weeks, and an invitation-only Social the User doesn't see (<see cref="ManagerAccess.SeenSocials"/>).</item>
/// <item>A week not open yet: 409 <c>session-not-open</c>; cancelled: <c>session-off</c>; started:
/// <c>session-started</c>; the Social ended: <c>social-ended</c>.</item>
/// <item><b>Limits:</b> a new In or Maybe from a Player the Social's limits keep out is a 409 (<c>outside-levels</c>,
/// <c>no-level</c>, <c>other-gender</c>), and from one not invited to an invitation-only Social (<c>not-invited</c>),
/// whose invitations override its limits (<see cref="Social.KeepsOut"/>). Out is always theirs to say, and so is the
/// answer they have, such as one a manager gave them by adding them, so they can still tick singles.</item>
/// <item>"Happy to play singles" is for a week with singles (a 400 otherwise), and Out leaves it unticked.</item>
/// </list>
/// </remarks>
public static class ReplyToSocialSession
{
    public static async Task<Results<NoContent, NotFound, ProblemHttpResult, ValidationProblem>> HandleAsync(
        Guid socialId,
        DateOnly date,
        Guid playerId,
        ReplyToSocialSessionRequest request,
        ClaimsPrincipal user,
        TennisDbContext db,
        ManagerAccess access,
        Notifier notifier,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        var userId = user.UserId();
        await using var transaction = await SocialLock.BeginForOwnPlayerAsync(db, socialId, playerId, userId, cancellationToken);
        if (transaction is null)
        {
            return TypedResults.NotFound();
        }

        var now = clock.GetUtcNow();
        var schedule = await SocialSchedule.LoadAsync(db, socialId, WeekRows.Around(now, date), cancellationToken);
        if (schedule is null)
        {
            return TypedResults.NotFound();
        }

        var player = await ClubMembers.Active(db)
            .Where(m => m.PlayerId == playerId
                && m.ClubId == schedule.Social.ClubId
                && m.Player.UserId == userId)
            // The Level in the Social's Club: each Club gives its own.
            .Select(m => new { m.Level, m.Player.Gender, Invited = db.SocialInvitations.Any(i => i.SocialId == socialId && i.PlayerId == m.PlayerId) })
            .SingleOrDefaultAsync(cancellationToken);
        if (player is null
            || schedule.Weeks.Week(date, now) is not { } week
            || !await access.SeenSocials(user, db.Socials.Where(s => s.Id == socialId)).AnyAsync(cancellationToken))
        {
            return TypedResults.NotFound();
        }

        if (schedule.RepliesClosed(week) is { } closed)
        {
            return closed;
        }

        var answer = request.Answer;
        if (request.HappyToPlaySingles && answer != SocialAnswer.Out && week.Settings.Singles == SocialSingles.None)
        {
            return TypedResults.ValidationProblem(new Dictionary<string, string[]>
            {
                ["happyToPlaySingles"] = ["This week has no singles, so leave this unticked."],
            });
        }

        var reply = await SocialList.ReplyOfAsync(db, socialId, date, playerId, cancellationToken);
        if (answer != SocialAnswer.Out && reply?.Answer != answer && schedule.Social.KeepsOut(player.Level, player.Gender, player.Invited) is { } limit)
        {
            return SocialList.KeptOut(limit, schedule.Social);
        }

        var gaps = await SocialGaps.BeforeAsync(db, schedule, now, cancellationToken);
        var places = await DrawnPlaces.BeforeAsync(db, schedule, now, cancellationToken);
        // A week with replies stays open, whatever happens to the weeks before it.
        schedule.KeepOpen(db, now);
        await SocialSchedule.RowAsync(db, socialId, date, cancellationToken);
        reply = await SocialList.AnswerAsync(db, socialId, date, playerId, reply, answer, now, cancellationToken);
        reply.HappyToPlaySingles = answer != SocialAnswer.Out && request.HappyToPlaySingles;
        await db.SaveChangesAsync(cancellationToken);
        await SocialDrawing.FollowAsync(db, socialId, date, cancellationToken);
        await places.TakeBackAsync(cancellationToken);
        var made = await gaps.MadeAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        SocialGaps.Raise(notifier, made, schedule.Social.ClubId, userId);
        return TypedResults.NoContent();
    }
}
