using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// Its manager adds a member's Player to a week's list (#15), skipping the Social's limits: In, at the end, as if they
/// had replied then. One In already keeps their place; a Maybe or an Out is In now. While the week is open, and on the
/// night too, until it ends (<see cref="SocialSchedule.ListClosed"/>). A Player who isn't a member of the Social's Club
/// is a 404.
/// </summary>
public static class AddPlayerToSocialList
{
    public static async Task<Results<NoContent, NotFound, ProblemHttpResult>> HandleAsync(
        Guid socialId,
        DateOnly date,
        Guid playerId,
        TennisDbContext db,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        await using var transaction = await SocialSchedule.LockForPlayerAsync(db, socialId, playerId, cancellationToken);
        var schedule = await SocialSchedule.LoadAsync(db, socialId, cancellationToken);
        var now = clock.GetUtcNow();
        if (schedule is null
            || !await db.ClubMemberships.AnyAsync(
                m => m.PlayerId == playerId && m.ClubId == schedule.Social.ClubId && m.Status == ClubMembershipStatus.Active,
                cancellationToken)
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
        await db.SaveChangesAsync(cancellationToken);
        // A draw made already follows the list: someone leaving hands their place to the next one waiting (#16).
        await SocialDrawing.FollowAsync(db, socialId, date, cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
