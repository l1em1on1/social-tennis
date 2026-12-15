using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// Its manager swaps two places in one round of a week's draw: on any court, either of them empty or not, so
/// whoever holds each plays the other's game in that round only. The manager can always override: the swap needn't keep
/// the games even. A swap is lost when the draw is made again.
/// </summary>
/// <remarks>
/// Until the week ends, on the night too: a cancelled week is a 409 <c>session-off</c>, one played <c>session-ended</c>,
/// an ended Social <c>social-ended</c>, and a week with no draw <c>no-draw</c>. A round the draw hasn't is a 404, and a
/// place it hasn't a 400.
/// </remarks>
public static class SwapInSocialDraw
{
    public static async Task<Results<NoContent, NotFound, ProblemHttpResult, ValidationProblem>> HandleAsync(
        Guid socialId,
        DateOnly date,
        int round,
        SwapInSocialDrawRequest request,
        TennisDbContext db,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        await using var transaction = await SocialSchedule.LockAsync(db, socialId, cancellationToken);
        var now = clock.GetUtcNow();
        var schedule = await SocialSchedule.LoadAsync(db, socialId, WeekRows.Around(now, date), cancellationToken);
        if (schedule?.Weeks.Week(date, now) is not { } week)
        {
            return TypedResults.NotFound();
        }

        if (SocialDrawing.ChangeClosed(schedule, week) is { } closed)
        {
            return closed;
        }

        var places = await db.SocialDrawPlaces.CountAsync(p => p.SocialId == socialId && p.Date == date, cancellationToken);
        if (places == 0)
        {
            return SocialDrawing.NoDraw();
        }

        var errors = new Dictionary<string, string[]>();
        foreach (var (key, place) in new[] { ("first", request.First), ("second", request.Second) })
        {
            if (place > places)
            {
                errors[key] = [$"There's no place {place} in this draw."];
            }
        }

        if (errors.Count > 0)
        {
            return TypedResults.ValidationProblem(errors);
        }

        var games = await db.SocialGames.Where(g => g.SocialId == socialId && g.Date == date && g.Round == round).ToListAsync(cancellationToken);
        if (games.Count == 0)
        {
            return TypedResults.NotFound();
        }

        int Swapped(int place) => place == request.First ? request.Second : place == request.Second ? request.First : place;
        foreach (var game in games)
        {
            game.Side1First = Swapped(game.Side1First);
            game.Side1Second = game.Side1Second is { } side1 ? Swapped(side1) : null;
            game.Side2First = Swapped(game.Side2First);
            game.Side2Second = game.Side2Second is { } side2 ? Swapped(side2) : null;
        }

        schedule.KeepOpen(db, now);
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
