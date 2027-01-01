using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Games;
using SocialTennis.Api.Features.Leagues.Contracts;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>
/// Its own path, not Relegation's (CONTEXT.md, Division). Every result stays where it was played, so a Team with a
/// Score this Stage waits for the close.
/// </summary>
public static class MoveTeam
{
    private sealed record Place(Guid TeamId, int Division, bool Withdrawn);

    public static async Task<Results<NoContent, NotFound, ValidationProblem, ProblemHttpResult>> HandleAsync(
        Guid leagueId,
        MoveTeamRequest request,
        TennisDbContext db,
        CancellationToken cancellationToken)
    {
        await using var transaction = await LeagueEntryLock.BeginAsync(db, leagueId, cancellationToken);
        await LeagueResultsLock.TakeAsync(db, leagueId, cancellationToken);
        var stage = await db.Stages
            .Where(s => s.LeagueId == leagueId)
            .OrderByDescending(s => s.Number)
            .Select(s => new { s.Id, Closed = s.ClosedAt != null })
            .FirstOrDefaultAsync(cancellationToken);
        var team = await db.Teams
            .Where(t => t.LeagueId == leagueId && t.Id == request.TeamId)
            .Select(t => new { Withdrawn = t.WithdrawnAt != null })
            .SingleOrDefaultAsync(cancellationToken);
        if (stage is null || team is null)
        {
            return TypedResults.NotFound();
        }

        if (stage.Closed)
        {
            return StageClose.AlreadyClosed();
        }

        var type = await db.Leagues.Where(l => l.Id == leagueId).Select(l => l.Type).SingleAsync(cancellationToken);
        if (LeagueFormat.Of(type).FixedDivisionSize is not null)
        {
            return Refusals.Conflict(RefusalCode.FoursomesFixed, "A Foursomes Division is fixed for the Stage.");
        }

        // Ahead of not-on-the-ladder: a withdrawn Team is on the ladder until the close and off it for good after, so
        // the web's words for that refusal, which say to add it at the close, would be wrong for it.
        if (team.Withdrawn)
        {
            return LeagueLadder.TeamWithdrawn();
        }

        var places = await db.LadderPlaces
            .Where(p => p.StageId == stage.Id)
            .OrderBy(p => p.Position)
            .Select(p => new Place(p.TeamId, p.Division, p.Team.WithdrawnAt != null))
            .ToListAsync(cancellationToken);
        if (places.SingleOrDefault(p => p.TeamId == request.TeamId) is not { } place)
        {
            return LeagueLadder.NotOnTheLadder();
        }

        var divisions = places.Max(p => p.Division);
        if (request.ToDivision > divisions || request.ToDivision == place.Division)
        {
            return TypedResults.ValidationProblem(new Dictionary<string, string[]>
            {
                ["toDivision"] = [request.ToDivision == place.Division
                    ? $"It's in Division {place.Division} already."
                    : $"This ladder has {divisions} Divisions."],
            });
        }

        if (await db.Games.AnyAsync(
                g => g.StageId == stage.Id && g.Score != null && g.Sides.Any(s => s.TeamId == request.TeamId), cancellationToken))
        {
            return LeagueLadder.HasResults();
        }

        // A withdrawn one leaves at the close, as the close's own floor counts it.
        if (places.Count(p => p.Division == place.Division && !p.Withdrawn) <= League.MinDivisionSize)
        {
            return LeagueLadder.DivisionTooSmall(place.Division);
        }

        // None has a Score, so no result goes with them.
        await db.Games
            .Where(g => g.StageId == stage.Id && g.Score == null && g.Sides.Any(s => s.TeamId == request.TeamId))
            .ExecuteDeleteAsync(cancellationToken);

        await PlaceAtTheBottomAsync(db, leagueId, stage.Id, places, request, cancellationToken);
        AddGames(db, leagueId, stage.Id, places, request);
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }

    /// <summary>
    /// A Division is a run of consecutive places, and a place's key is its position, so every place is renumbered.
    /// </summary>
    private static async Task PlaceAtTheBottomAsync(
        TennisDbContext db, Guid leagueId, Guid stageId, List<Place> places, MoveTeamRequest request, CancellationToken cancellationToken)
    {
        var order = places
            .Where(p => p.TeamId != request.TeamId)
            .Select(p => (p.TeamId, p.Division))
            .ToList();
        order.Insert(order.FindLastIndex(p => p.Division == request.ToDivision) + 1, (request.TeamId, request.ToDivision));
        await db.LadderPlaces.Where(p => p.StageId == stageId).ExecuteDeleteAsync(cancellationToken);
        db.LadderPlaces.AddRange(order.Select((place, index) => new LadderPlace
        {
            StageId = stageId,
            LeagueId = leagueId,
            Position = index + 1,
            Division = place.Division,
            TeamId = place.TeamId,
        }));
    }

    /// <summary>
    /// It plays each of them once; they're higher, so each is Side 1. Not a withdrawn Team: nobody could play the Game,
    /// and it would hold up the close.
    /// </summary>
    private static void AddGames(TennisDbContext db, Guid leagueId, Guid stageId, List<Place> places, MoveTeamRequest request)
    {
        foreach (var opponent in places.Where(p => p.Division == request.ToDivision && !p.Withdrawn))
        {
            var game = new Game { Id = Guid.NewGuid(), LeagueId = leagueId, StageId = stageId, Division = request.ToDivision };
            game.Sides.Add(new GameSide { LeagueId = leagueId, Side = 1, TeamId = opponent.TeamId });
            game.Sides.Add(new GameSide { LeagueId = leagueId, Side = 2, TeamId = request.TeamId });
            db.Games.Add(game);
        }
    }
}
