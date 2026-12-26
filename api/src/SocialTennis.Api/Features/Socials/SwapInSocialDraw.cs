using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;

namespace SocialTennis.Api.Features.Socials;

/// <summary>Any two places: the manager can always override, so the swap needn't keep the games even.</summary>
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
        await using var transaction = await SocialLock.BeginAsync(db, socialId, cancellationToken);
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
