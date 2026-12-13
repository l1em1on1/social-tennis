using System.Linq.Expressions;
using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Leagues.Contracts;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>
/// The Leagues of a Club the caller runs, latest start first: all of them for its managers, and their own for a League
/// manager. Those still to end, or with <c>ended</c>, those that have.
/// </summary>
public static class GetClubLeagues
{
    /// <param name="ended">The Leagues that have ended, not those still to.</param>
    public static async Task<Results<Ok<GetClubLeaguesResponse>, NotFound>> HandleAsync(
        Guid clubId,
        ClaimsPrincipal user,
        TennisDbContext db,
        ManagerAccess access,
        [FromQuery] bool ended = false,
        CancellationToken cancellationToken = default)
    {
        if (!await db.Clubs.AnyAsync(c => c.Id == clubId, cancellationToken))
        {
            return TypedResults.NotFound();
        }

        var run = access.LeaguesRunIn(user, clubId);
        var leagues = await run
            .Where(Ended(ended))
            .OrderByDescending(l => l.StartDate)
            .ThenBy(l => l.Name)
            .Select(l => new ClubLeague(
                l.Id,
                l.Name,
                l.Type,
                l.Structure,
                l.StartDate,
                l.EndDate,
                l.StageLength,
                l.StageRoll,
                l.ScoreFormat,
                l.DivisionSize,
                l.StandingsMode,
                l.Participants.Count,
                l.JoinRequests.Count(r => r.Status == LeagueJoinRequestStatus.Pending),
                l.Stages
                    .OrderByDescending(s => s.Number)
                    .Select(s => new LeagueStageSummary(s.Number, s.StartDate, s.EndDate))
                    .FirstOrDefault()))
            .ToListAsync(cancellationToken);
        var endedCount = ended ? leagues.Count : await run.CountAsync(Ended(true), cancellationToken);

        return TypedResults.Ok(new GetClubLeaguesResponse(leagues, new PageInfo(leagues.Count), endedCount));
    }

    /// <summary>
    /// The Leagues that have ended, or those still to. One has ended once its last Stage has closed, which leaves it
    /// Stages and none open, since closing the last opens no other (<see cref="StageClose"/>). One not started has none.
    /// </summary>
    private static Expression<Func<League, bool>> Ended(bool ended) =>
        l => (l.Stages.Any() && l.Stages.All(s => s.ClosedAt != null)) == ended;
}
