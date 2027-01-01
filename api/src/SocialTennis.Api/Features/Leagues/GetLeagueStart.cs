using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Leagues.Contracts;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>
/// Changes nothing. Foursomes is proposed in as many Divisions of 4 as fit: the Manager leaves the rest out, or finds
/// more.
/// </summary>
public static class GetLeagueStart
{
    public static async Task<Results<Ok<GetLeagueStartResponse>, NotFound, ProblemHttpResult>> HandleAsync(
        Guid leagueId,
        TennisDbContext db,
        CancellationToken cancellationToken)
    {
        var league = await db.Leagues
            .Where(l => l.Id == leagueId)
            .Select(l => new { l.ClubId, l.Type, l.Structure, l.StartDate, l.EndDate, l.StageLength, l.DivisionSize })
            .SingleOrDefaultAsync(cancellationToken);
        if (league is null)
        {
            return TypedResults.NotFound();
        }

        if (await LeagueLadder.CannotStartAsync(db, leagueId, league.Structure, cancellationToken) is { } refusal)
        {
            return refusal;
        }

        var teams = await db.Teams
            .Where(t => t.LeagueId == leagueId)
            .Select(t => new
            {
                t.Id,
                Players = t.Members
                    .OrderBy(m => m.JoinedAt)
                    .ThenBy(m => m.PlayerId)
                    .Select(m => new { m.PlayerId, m.Player.Name, m.JoinedAt })
                    .ToList(),
            })
            .ToListAsync(cancellationToken);
        var format = LeagueFormat.Of(league.Type);
        var ratings = await ClubRatings.ReadAsync(db, league.ClubId, format.Kind, teams.SelectMany(t => t.Players.Select(p => p.PlayerId)), cancellationToken);
        var unpaired = await LeagueLadder.UnpairedAsync(db, leagueId, league.Type, cancellationToken);
        var pendingRequests = await db.LeagueJoinRequests.CountAsync(
            r => r.LeagueId == leagueId && r.Status == LeagueJoinRequestStatus.Pending, cancellationToken);

        var competitors = teams
            .Where(t => t.Players.Count > 0)
            .Select(t => new LeagueStartCompetitor(
                t.Id,
                [.. t.Players.Select(p => new LeagueStartPlayer(p.PlayerId, p.Name))],
                ratings.AverageOf(t.Players.Select(p => p.PlayerId)),
                t.Players.Min(p => p.JoinedAt)))
            .OrderByDescending(c => c.Rating)
            .ThenBy(c => c.JoinedAt)
            .ThenBy(c => c.TeamId)
            .ToList();

        var (start, end) = StageDates.First(league.StartDate, league.EndDate, league.StageLength);
        var size = format.FixedDivisionSize ?? league.DivisionSize ?? League.DefaultDivisionSize;
        return TypedResults.Ok(new GetLeagueStartResponse(
            competitors,
            size,
            format.ProposeDivisions(competitors.Count, size),
            unpaired,
            pendingRequests,
            new LeagueStageSummary(1, start, end)));
    }
}
