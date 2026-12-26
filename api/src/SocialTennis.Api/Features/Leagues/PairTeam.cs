using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Leagues.Contracts;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>After the start too: the new Team waits off the ladder until a close gives it a place.</summary>
public static class PairTeam
{
    public static async Task<Results<Created<PairTeamResponse>, NotFound, ProblemHttpResult>> HandleAsync(
        Guid leagueId,
        PairTeamRequest request,
        TennisDbContext db,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        await using var transaction = await LeagueEntryLock.BeginAsync(db, leagueId, cancellationToken);
        var type = await db.Leagues
            .Where(l => l.Id == leagueId)
            .Select(l => (LeagueType?)l.Type)
            .SingleOrDefaultAsync(cancellationToken);
        if (type is null)
        {
            return TypedResults.NotFound();
        }
        if (!LeagueFormat.Of(type.Value).HasPartners)
        {
            return LeagueTeams.NotDoubles();
        }
        var playerIds = new[] { request.FirstPlayerId, request.SecondPlayerId };
        var unpaired = await db.LeagueParticipants
            .CountAsync(p => p.LeagueId == leagueId && playerIds.Contains(p.PlayerId) && p.TeamId == null, cancellationToken);
        if (unpaired != 2)
        {
            return Refusals.Conflict(
                RefusalCode.NotUnpaired,
                title: "Both Players must be in the League without a partner.",
                detail: "The lists below are up to date.");
        }
        var team = new Team { Id = Guid.NewGuid(), LeagueId = leagueId, CreatedAt = clock.GetUtcNow() };
        db.Teams.Add(team);
        await db.SaveChangesAsync(cancellationToken);
        await db.LeagueParticipants
            .Where(p => p.LeagueId == leagueId && playerIds.Contains(p.PlayerId))
            .ExecuteUpdateAsync(set => set.SetProperty(p => p.TeamId, team.Id), cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return TypedResults.Created((string?)null, new PairTeamResponse(team.Id));
    }
}
