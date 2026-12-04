using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// A game played in the river, added with its score by picking its players from the draw (#16, PR 7). For scores put in
/// after the night: the app works out each round from the one before, so a round whose scores aren't all in has nothing
/// after it yet, and a round it worked out may not be what was played. Anyone in the game adds it, or whoever runs the
/// Social, when its score could go in (<see cref="ScoreSocialGame"/>).
/// </summary>
/// <remarks>
/// <list type="bullet">
/// <item><b>Its players</b> are the draw's places, as their holders held them in that round: those who played a round with
/// a score (<see cref="Contracts.SocialDrawRound.Places"/>), someone who has left since included, or who hold the places
/// now. So it's one of the round's games like any other, and the river carries on from it.</item>
/// <item><b>It takes the place</b> of any game in that round on its court or with one of its players, as long as none of
/// those has a score (409 <c>game-scored</c>): what the app worked out wasn't played that way.</item>
/// <item>Refused with 409: a format other than the river (<c>not-the-river</c>), whose rounds are all drawn; a week with
/// no draw (<c>no-draw</c>); a place nobody held in that round (<c>not-in-the-draw</c>); in a round without a score, a
/// draw whose holders changed since the players were picked (<c>draw-changed</c>, by its places' version, #349 review);
/// and what refuses a score. A round or court
/// the draw hasn't, the wrong number a side, or a level score on a court of the river, is a 400.</item>
/// </list>
/// </remarks>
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
        await using var transaction = await SocialSchedule.LockAsync(db, socialId, cancellationToken);
        var schedule = await SocialSchedule.LoadAsync(db, socialId, cancellationToken);
        var now = clock.GetUtcNow();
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
            return Refused("not-the-river", "Games are added in the river only: in this draw, every round is drawn already.");
        }

        var errors = new Dictionary<string, string[]>();
        var river = SocialDrawing.RiverCourts(draw);
        var courts = draw.DoublesCourts + draw.SinglesCourts;
        if (request.Round > draw.Rounds)
        {
            errors["round"] = [$"This draw has {draw.Rounds} rounds."];
        }

        if (request.Court > courts)
        {
            errors["court"] = [$"This draw has {courts} {(courts == 1 ? "court" : "courts")}."];
        }
        else if (request.Side1.Count != (draw.DoublesCourts > 0 && request.Court <= river ? 2 : 1))
        {
            errors["side1"] = [draw.DoublesCourts > 0 && request.Court <= river ? "Pick two a side on a doubles court." : "Pick one a side on a singles court."];
        }
        else if (request.Court <= river && request.Side1Games == request.Side2Games)
        {
            errors["side2Games"] = [SocialDrawing.LevelInTheRiver];
        }

        if (errors.Count > 0)
        {
            return TypedResults.ValidationProblem(errors);
        }

        // Each place by who held it in that round: those who played it, someone who has left since included, once it has
        // a score; who holds it now otherwise. An empty place, or one the draw hasn't, played nobody.
        var holders = await SocialDrawing.HoldersAsync(db, socialId, date, request.Round, cancellationToken);
        // A round without a score has its holders now: if the list changed them since the players were picked, they
        // may not be who was picked (#349 review). A round with one keeps its own, which nothing changes.
        if (!await db.SocialRoundPlaces.AnyAsync(k => k.SocialId == socialId && k.Date == date && k.Round == request.Round, cancellationToken))
        {
            var heldNow = await db.SocialDrawPlaces.AsNoTracking()
                .Where(p => p.SocialId == socialId && p.Date == date)
                .OrderBy(p => p.Place)
                .Select(p => p.EntryId)
                .ToListAsync(cancellationToken);
            if (SocialDraw.PlacesVersion(heldNow) != request.PlacesVersion)
            {
                return Refused("draw-changed", "The draw changed while you were picking. Have a look and pick again.");
            }
        }

        var (side1, side2) = (request.Side1, request.Side2);
        var places = side1.Concat(side2).ToHashSet();
        if (places.Any(place => !holders.ContainsKey(place)))
        {
            return Refused("not-in-the-draw", "Pick players from the draw for that round: someone you picked wasn't in it.");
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
            return Refused("game-scored", "One of these players' games in that round has a score already. Change that one instead.");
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

    private static ProblemHttpResult Refused(string type, string title) =>
        TypedResults.Problem(statusCode: StatusCodes.Status409Conflict, type: type, title: title);
}
