using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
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
/// started, its current Stage and the Player's place on the ladder; in a
/// doubles League they could ask to join, whom they could name as partner.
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
        if (!await HeldPlayers.IsHeldByAsync(db, playerId, userId, cancellationToken))
        {
            return TypedResults.NotFound();
        }

        var members = ClubMembers.Active(db);
        var endedLeagues = LeagueEnd.Ended(db);
        var leagues = await db.Leagues
            .Where(l => members.Any(m => m.ClubId == l.ClubId && m.PlayerId == playerId))
            // An ended League is nothing to join: it's listed only for a Player in it, or with a request on it, to see
            // what became of asking. A waiting one naming them as partner is theirs too, until it's taken back.
            .Where(l => !endedLeagues.Any(e => e.Id == l.Id)
                || l.Participants.Any(p => p.PlayerId == playerId)
                || l.JoinRequests.Any(r => r.PlayerId == playerId || (r.PartnerId == playerId && r.Status == LeagueJoinRequestStatus.Pending)))
            .OrderByDescending(l => l.StartDate)
            .ThenBy(l => l.Name)
            .Select(l => new PlayerLeague(
                l.Id,
                l.ClubId,
                l.Club.Name,
                l.Club.TimeZone,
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
                endedLeagues.Any(e => e.Id == l.Id)))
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

        // Whom the Player could name as partner, in each doubles League they could still ask to join: one query for them
        // all, however many there are.
        var askable = leagues
            .Where(l => LeagueFormat.Of(l.Type).HasPartners && !l.Joined && !l.Ended && l.JoinRequest is null && l.PartnerRequest is null)
            .Select(l => l.Id)
            .ToList();
        if (askable.Count > 0)
        {
            var candidates = (await PartnerCandidates(db, askable, playerId).ToListAsync(cancellationToken))
                .ToLookup(c => c.LeagueId, c => new LeaguePartner(c.PlayerId, c.Name));
            leagues =
            [
                .. leagues.Select(league => askable.Contains(league.Id)
                    ? league with { PartnerCandidates = [.. candidates[league.Id]] }
                    : league),
            ];
        }

        return TypedResults.Ok(new GetPlayerLeaguesResponse(leagues, new PageInfo(leagues.Count)));
    }

    /// <summary>
    /// The Club members the Player could ask to join each League with, by name only: not the Player, nobody in a Team
    /// in it, and nobody in a request still waiting there. The User's other Players are included. Asking checks
    /// again, so the list is only a guide. By name within each League.
    /// </summary>
    private static IQueryable<Candidate> PartnerCandidates(TennisDbContext db, List<Guid> leagueIds, Guid playerId)
    {
        var members = ClubMembers.Active(db);
        return
            from l in db.Leagues
            where leagueIds.Contains(l.Id)
            from m in members.Where(m => m.ClubId == l.ClubId)
            where m.PlayerId != playerId
                && !db.LeagueParticipants.Any(p => p.LeagueId == l.Id && p.PlayerId == m.PlayerId && p.TeamId != null)
                && !db.LeagueJoinRequests.Any(r => r.LeagueId == l.Id
                    && r.Status == LeagueJoinRequestStatus.Pending
                    && (r.PlayerId == m.PlayerId || r.PartnerId == m.PlayerId))
            orderby m.Player.Name, m.PlayerId
            select new Candidate(l.Id, m.PlayerId, m.Player.Name);
    }

    private sealed record Candidate(Guid LeagueId, Guid PlayerId, string Name);
}
