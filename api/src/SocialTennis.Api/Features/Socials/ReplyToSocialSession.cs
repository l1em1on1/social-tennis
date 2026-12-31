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
/// A new answer goes to the end of the week's order; the same answer again keeps its place. The limits don't touch the
/// answer a Player has, such as one a manager gave them, so they can still tick singles.
/// </summary>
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
        if (answer != SocialAnswer.Out)
        {
            await SocialFollows.FollowAsync(db, schedule.Social, playerId, cancellationToken);
        }

        await db.SaveChangesAsync(cancellationToken);
        await SocialDrawing.FollowAsync(db, socialId, date, cancellationToken);
        await places.TakeBackAsync(cancellationToken);
        var made = await gaps.MadeAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        SocialGaps.Raise(notifier, made, schedule.Social.ClubId, userId);
        return TypedResults.NoContent();
    }
}
