using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// For scores put in after the night, when the app has worked out a round otherwise than it was played, or hasn't yet.
/// The game takes the place of any in that round on its court or with one of its players, unless one of those has a
/// score.
/// </summary>
public static class AddSocialGame
{
    public static async Task<Results<Created<AddSocialGameResponse>, NotFound, ProblemHttpResult, ValidationProblem>> HandleAsync(
        Guid socialId,
        DateOnly date,
        AddSocialGameRequest request,
        ClaimsPrincipal user,
        TennisDbContext db,
        ManagerAccess access,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        var runs = await access.RunsSocialAsync(user, socialId, cancellationToken);
        await using var transaction = await SocialLock.BeginAsync(db, socialId, cancellationToken);
        var now = clock.GetUtcNow();
        var schedule = await SocialSchedule.LoadAsync(db, socialId, WeekRows.Around(now, date), cancellationToken);
        if (schedule?.Weeks.Week(date, now) is not { } week)
        {
            return TypedResults.NotFound();
        }

        if (SocialDrawing.ScoringClosed(week) is { } closed)
        {
            return closed;
        }

        if (await db.SocialDraws.AsNoTracking().SingleOrDefaultAsync(d => d.SocialId == socialId && d.Date == date, cancellationToken) is not { } draw)
        {
            return SocialDrawing.NoDraw();
        }

        if (draw.Format != SocialFormat.UpAndDownTheRiver)
        {
            return Refusals.Conflict(RefusalCode.NotTheRiver, "The draw isn't up and down the river.");
        }

        var errors = Problems(request, draw);
        if (errors.Count > 0)
        {
            return TypedResults.ValidationProblem(errors);
        }

        // Someone who has left since still holds their place in a round with a score.
        var holders = await SocialDrawing.HoldersAsync(db, socialId, date, request.Round, cancellationToken);
        // The round's holders now, against those the players were picked from: the list may have changed
        // them since, and the round may have got its first score since, keeping the new ones.
        var count = await db.SocialDrawPlaces.CountAsync(p => p.SocialId == socialId && p.Date == date, cancellationToken);
        var version = SocialDraw.PlacesVersion(Enumerable.Range(1, count)
            .Select(place => holders.TryGetValue(place, out var holder) ? SocialDrawing.HolderKey(holder.EntryId, holder.PlayerId) : null));
        if (version != request.PlacesVersion)
        {
            return Refusals.Conflict(RefusalCode.DrawChanged, "The draw has a newer version.");
        }

        var (side1, side2) = (request.Side1, request.Side2);
        var places = side1.Concat(side2).ToHashSet();
        if (places.Any(place => !holders.ContainsKey(place)))
        {
            return Refusals.Conflict(RefusalCode.NotInTheDraw, "A picked player isn't in the draw for that round.");
        }

        if (!runs)
        {
            var yours = await SocialDrawing.PlayersOfAsync(db, schedule.Social.ClubId, user.UserId(), cancellationToken);
            if (!places.Any(p => holders[p].PlayerId is { } id && yours.Contains(id)))
            {
                return SocialDrawing.NotInGame();
            }
        }

        var round = await db.SocialGames.Where(g => g.SocialId == socialId && g.Date == date && g.Round == request.Round).ToListAsync(cancellationToken);
        var replaced = round.Where(g => g.Court == request.Court || g.Places().Any(places.Contains)).ToList();
        if (replaced.Any(g => g.Scored))
        {
            return Refusals.Conflict(RefusalCode.GameScored, "The court, or a picked player, has a scored game in that round.");
        }

        schedule.KeepOpen(db, now);
        await SocialDrawing.KeepRoundAsync(db, socialId, date, request.Round, cancellationToken);
        db.SocialGames.RemoveRange(replaced);
        // Gone first: the new game may take a replaced one's court.
        await db.SaveChangesAsync(cancellationToken);
        var game = SocialDrawing.NewGame(socialId, date, request.Round, request.Court, side1, side2);
        game.Side1Games = request.Side1Games;
        game.Side2Games = request.Side2Games;
        game.ScoredAt = now;
        db.SocialGames.Add(game);
        await db.SaveChangesAsync(cancellationToken);
        await SocialDrawing.AdvanceRiverAsync(db, draw, request.Round, winnerChanged: true, cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return TypedResults.Created((string?)null, new AddSocialGameResponse(game.Id));
    }

    private static Dictionary<string, string[]> Problems(AddSocialGameRequest request, SocialDraw draw)
    {
        var errors = new Dictionary<string, string[]>();
        if (request.Round > draw.Rounds)
        {
            errors["round"] = [$"This draw has {draw.Rounds} rounds."];
        }

        var courts = draw.DoublesCourts + draw.SinglesCourts;
        var doubles = request.Court <= draw.DoublesCourts;
        if (request.Court > courts)
        {
            errors["court"] = [$"This draw has {courts} {(courts == 1 ? "court" : "courts")}."];
        }
        else if (request.Side1.Count != (doubles ? 2 : 1))
        {
            errors["side1"] = [doubles ? "Pick two a side on a doubles court." : "Pick one a side on a singles court."];
        }
        else if (request.Court <= SocialDrawing.RiverCourts(draw) && request.Side1Games == request.Side2Games)
        {
            errors["side2Games"] = [SocialDrawing.LevelInTheRiver];
        }

        return errors;
    }
}
