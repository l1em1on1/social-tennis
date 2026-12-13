using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Leagues.Contracts;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>
/// The Leagues at Clubs one of the signed-in User's Players is a member of: the
/// ones it is in and the ones it could join, which an ended League isn't, with
/// its own Join Request on each, and a waiting request that names it as a
/// partner. Once a League has
/// started, its current Stage and the Player's place on the ladder.
/// Latest start first. Another User's Player is a 404. A Player removed from a
/// Club, or who left it, no longer sees that Club's Leagues.
/// </summary>
public static class GetPlayerLeagues
{
    public static async Task<Results<Ok<GetPlayerLeaguesResponse>, NotFound>> HandleAsync(
        Guid playerId,
        ClaimsPrincipal user,
        TennisDbContext db,
        CancellationToken cancellationToken)
    {
        var userId = user.UserId();
        if (!await db.Players.AnyAsync(p => p.Id == playerId && p.UserId == userId, cancellationToken))
        {
            return TypedResults.NotFound();
        }

        var members = ClubMembers.Active(db);
        var leagues = await db.Leagues
            .Where(l => members.Any(m => m.ClubId == l.ClubId && m.PlayerId == playerId))
            // An ended League is nothing to join (#519): only one the Player is in, or with a request they're in
            // still waiting from before last closes deleted them, so they can take it back.
            .Where(l => l.Participants.Any(p => p.PlayerId == playerId)
                || !l.Stages.OrderByDescending(s => s.Number).Select(s => s.ClosedAt != null).FirstOrDefault()
                || l.JoinRequests.Any(r => r.Status == LeagueJoinRequestStatus.Pending && (r.PlayerId == playerId || r.PartnerId == playerId)))
            .OrderByDescending(l => l.StartDate)
            .ThenBy(l => l.Name)
            .Select(l => new PlayerLeague(
                l.Id,
                l.ClubId,
                l.Club.Name,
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
                l.Participants.Any(p => p.PlayerId == playerId),
                l.JoinRequests
                    .Where(r => r.PlayerId == playerId)
                    .Select(r => new PlayerLeagueJoinRequest(
                        r.Status, r.RequestedAt, r.DecidedAt, r.Partner != null ? r.Partner.Name : null))
                    .SingleOrDefault(),
                l.Participants
                    .Where(p => p.PlayerId == playerId && p.TeamId != null)
                    .SelectMany(p => p.Team!.Members)
                    .Where(m => m.PlayerId != playerId)
                    .Select(m => m.Player.Name)
                    .FirstOrDefault(),
                // Waiting only: once rejected, the request no longer concerns
                // the partner, who is free to ask. At most one, as asking
                // enforces; FirstOrDefault so a second can't break the page.
                l.JoinRequests
                    .Where(r => r.PartnerId == playerId && r.Status == LeagueJoinRequestStatus.Pending)
                    .Select(r => new PlayerLeaguePartnerRequest(r.PlayerId, r.Player.Name, r.RequestedAt))
                    .FirstOrDefault(),
                l.Stages
                    .OrderByDescending(s => s.Number)
                    .Select(s => new LeagueStageSummary(s.Number, s.StartDate, s.EndDate))
                    .FirstOrDefault(),
                null,
                // The withdrawal request that matters to the Player's Team: one waiting, else a partner leaving at
                // the close, else the accepted one, else the latest declined. Only the current pair's: a request from
                // before a partner swap was the old pair's, and the swap settled it.
                db.WithdrawalRequests
                    .Where(r => r.LeagueId == l.Id && l.Participants.Any(p => p.PlayerId == playerId && p.TeamId == r.TeamId)
                        && r.Status != WithdrawalStatus.PartnerSwapped
                        && (r.Team.PartnerSwappedAt == null || r.RequestedAt > r.Team.PartnerSwappedAt))
                    .OrderBy(r => r.Status == WithdrawalStatus.Pending ? 0
                        : r.Status == WithdrawalStatus.PartnerLeaving ? 1
                        : r.Status == WithdrawalStatus.Accepted ? 2
                        : 3)
                    .ThenByDescending(r => r.RequestedAt)
                    .Select(r => new PlayerLeagueWithdrawal(r.Status, r.RequestedAt, r.DecidedAt, r.PlayerId))
                    .FirstOrDefault(),
                // As the ladder says it: the latest Stage is closed, so the League has ended.
                l.Stages.OrderByDescending(s => s.Number).Select(s => s.ClosedAt != null).FirstOrDefault()))
            .ToListAsync(cancellationToken);

        // Where the Player is on each started League's ladder: their
        // Division, and the other Teams in it, whom they play once each this
        // Stage (ADR-0031). Nothing if they aren't placed.
        var started = leagues.Where(l => l.Joined && l.Stage is not null).Select(l => l.Id).ToList();
        if (started.Count > 0)
        {
            var mine = await db.LadderPlaces
                .Where(p => started.Contains(p.LeagueId)
                    && !db.Stages.Any(n => n.LeagueId == p.LeagueId && n.Number > p.Stage.Number)
                    && p.Team.Members.Any(m => m.PlayerId == playerId))
                .Select(p => new
                {
                    p.LeagueId,
                    p.Division,
                    Opponents = p.Stage.Places
                        .Where(other => other.Division == p.Division && other.TeamId != p.TeamId)
                        .OrderBy(other => other.Position)
                        .Select(other => new PlayerLeagueOpponent(
                            other.TeamId,
                            other.Team.Members.OrderBy(m => m.JoinedAt).ThenBy(m => m.PlayerId).Select(m => m.Player.Name).ToList()))
                        .ToList(),
                })
                // The opponents' Players nest within the opponents: one query multiplies no rows (docs/agents/api-endpoints.md, "Queries").
                .AsSingleQuery()
                .ToListAsync(cancellationToken);
            var places = mine.ToDictionary(p => p.LeagueId);
            leagues =
            [
                .. leagues.Select(league => places.TryGetValue(league.Id, out var place)
                    ? league with { Place = new PlayerLeaguePlace(place.Division, place.Opponents) }
                    : league),
            ];
        }

        return TypedResults.Ok(new GetPlayerLeaguesResponse(leagues, new PageInfo(leagues.Count)));
    }
}
