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
/// manager. Those that still need their managers, or with <c>ended</c>, those that have ended and don't.
/// </summary>
public static class GetClubLeagues
{
    /// <param name="ended">The Leagues that have ended with no Join Request waiting, not the others.</param>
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

        // Each League with whether it has ended, and whether it's done with: ended, with no Join Request waiting. As the
        // ladder says it: the latest Stage is closed, so the League has ended, since closing the last opens no other
        // (StageClose). One not started has no Stage. An ended one someone is asking to join still needs its managers,
        // so it stays with the others, where its request shows.
        var run = access.LeaguesRunIn(user, clubId)
            .Select(l => new
            {
                League = l,
                Ended = l.Stages.OrderByDescending(s => s.Number).Select(s => s.ClosedAt != null).FirstOrDefault(),
                Waiting = l.JoinRequests.Any(r => r.Status == LeagueJoinRequestStatus.Pending),
            })
            .Select(x => new { x.League, x.Ended, Done = x.Ended && !x.Waiting });
        var leagues = await run
            .Where(x => x.Done == ended)
            .OrderByDescending(x => x.League.StartDate)
            .ThenBy(x => x.League.Name)
            .Select(x => new ClubLeague(
                x.League.Id,
                x.League.Name,
                x.League.Type,
                x.League.Structure,
                x.League.StartDate,
                x.League.EndDate,
                x.League.StageLength,
                x.League.StageRoll,
                x.League.ScoreFormat,
                x.League.DivisionSize,
                x.League.StandingsMode,
                x.League.Participants.Count,
                x.League.JoinRequests.Count(r => r.Status == LeagueJoinRequestStatus.Pending),
                x.League.Stages
                    .OrderByDescending(s => s.Number)
                    .Select(s => new LeagueStageSummary(s.Number, s.StartDate, s.EndDate))
                    .FirstOrDefault(),
                x.Ended))
            .ToListAsync(cancellationToken);
        var endedCount = ended ? leagues.Count : await run.CountAsync(x => x.Done, cancellationToken);

        return TypedResults.Ok(new GetClubLeaguesResponse(leagues, new PageInfo(leagues.Count), endedCount));
    }
}
