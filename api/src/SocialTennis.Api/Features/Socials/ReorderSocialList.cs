using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// Its manager puts a week's list in the order they want (#15): moved up and down on the screen, and sent whole, as
/// the League start sends its ladder (#7). The places follow the new order. While the week is open, and on the night too, until it ends.
/// </summary>
/// <remarks>
/// The order must name every In on the list, each once, and nothing else: if someone replied or left since the
/// screen loaded, it's a 409 <c>list-changed</c> and nothing moves. The Ins take the positions they held between
/// them, in the new order, so the Maybes keep theirs and a new reply still goes to the end.
/// </remarks>
public static class ReorderSocialList
{
    public static async Task<Results<NoContent, NotFound, ProblemHttpResult>> HandleAsync(
        Guid socialId,
        DateOnly date,
        ReorderSocialListRequest request,
        TennisDbContext db,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        await using var transaction = await SocialSchedule.LockAsync(db, socialId, cancellationToken);
        var schedule = await SocialSchedule.LoadAsync(db, socialId, cancellationToken);
        var now = clock.GetUtcNow();
        if (schedule?.Weeks.Week(date, now) is not { } week)
        {
            return TypedResults.NotFound();
        }

        if (schedule.ListClosed(week) is { } closed)
        {
            return closed;
        }

        var ins = await db.SocialReplies
            .Where(r => r.SocialId == socialId && r.Date == date && r.Answer == SocialAnswer.In)
            .ToDictionaryAsync(r => r.Id, cancellationToken);
        if (ins.Count != request.Order.Count || !request.Order.All(ins.ContainsKey))
        {
            return TypedResults.Problem(
                statusCode: StatusCodes.Status409Conflict,
                type: "list-changed",
                title: "The list changed while you were sorting it. Have a look and try again.");
        }

        schedule.KeepOpen(db, now);
        var positions = ins.Values.Select(r => r.Position).Order().ToList();
        for (var i = 0; i < request.Order.Count; i++)
        {
            ins[request.Order[i]].Position = positions[i];
        }

        await db.SaveChangesAsync(cancellationToken);
        // A draw made already follows the list: someone leaving hands their place to the next one waiting (#16).
        await SocialDrawing.FollowAsync(db, socialId, date, cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
