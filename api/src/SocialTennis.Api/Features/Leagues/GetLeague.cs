using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Leagues.Contracts;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>
/// A Player who has left the Club reads as anyone new: their Level and Rating went with the membership.
/// </summary>
public static class GetLeague
{
    public static async Task<Results<Ok<GetLeagueResponse>, NotFound>> HandleAsync(
        Guid leagueId,
        ClaimsPrincipal user,
        TennisDbContext db,
        ManagerAccess access,
        CancellationToken cancellationToken)
    {
        if (await ReadAsync(db, leagueId, cancellationToken) is not { } league)
        {
            return TypedResults.NotFound();
        }

        var runsClub = await access.RunsClubAsync(user, league.ClubId, cancellationToken);
        var managers = await LeagueManagerList.OfAsync(db, leagueId, cancellationToken);
        var places = league.Stage is null
            ? new Dictionary<Guid, (int Position, int Division)>()
            : await db.LadderPlaces
                .Where(p => p.LeagueId == leagueId && p.Stage.Number == league.Stage.Number)
                .ToDictionaryAsync(p => p.TeamId, p => (p.Position, p.Division), cancellationToken);

        var ratings = await ClubRatings.ReadAsync(
            db,
            league.ClubId,
            LeagueFormat.Of(league.Type).Kind,
            [
                .. league.Participants.Select(p => p.PlayerId),
                .. league.JoinRequests.Select(r => r.PlayerId),
                .. league.JoinRequests.Where(r => r.Partner is not null).Select(r => r.Partner!.PlayerId),
            ],
            cancellationToken);

        return TypedResults.Ok(league with
        {
            Participants = [.. league.Participants.Select(p => p with { Rating = ratings.Of(p.PlayerId) })],
            JoinRequests =
            [
                .. league.JoinRequests.Select(r => r with
                {
                    Rating = ratings.Of(r.PlayerId),
                    Partner = r.Partner is null ? null : r.Partner with { Rating = ratings.Of(r.Partner.PlayerId) },
                }),
            ],
            Teams =
            [
                .. league.Teams.Select(team => (places.TryGetValue(team.Id, out var place)
                    ? team with { Position = place.Position, Division = place.Division }
                    : team) with { Rating = ratings.AverageOf(team.PlayerIds) }),
            ],
            Managers = [.. managers.Select(m => new LeagueManagerSummary(m.UserId, m.Name, runsClub ? m.Email : null))],
            RunsClub = runsClub,
        });
    }

    /// <summary>All but the Ratings, the places on the ladder and the managers.</summary>
    private static Task<GetLeagueResponse?> ReadAsync(TennisDbContext db, Guid leagueId, CancellationToken cancellationToken) =>
        db.Leagues
            .Where(l => l.Id == leagueId)
            .Select(l => new GetLeagueResponse(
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
                l.SubstitutesAllowed,
                l.ConfirmScores,
                l.Participants
                    .OrderBy(p => p.JoinedAt)
                    .ThenBy(p => p.Player.Name)
                    .Select(p => new LeagueParticipantSummary(
                        p.PlayerId,
                        p.Player.Name,
                        p.Player.User != null ? p.Player.User.Email : null,
                        // Ratings are filled in after, from the League's Club.
                        0,
                        p.JoinedAt,
                        p.Player.Gender,
                        p.TeamId))
                    .ToList(),
                l.JoinRequests
                    .OrderBy(r => r.Status != LeagueJoinRequestStatus.Pending)
                    .ThenBy(r => r.Status == LeagueJoinRequestStatus.Pending ? r.RequestedAt : DateTimeOffset.MinValue)
                    .ThenByDescending(r => r.DecidedAt)
                    .Select(r => new LeagueJoinRequestSummary(
                        r.PlayerId,
                        r.Player.Name,
                        // A Former player's own requests are deleted with their User.
                        r.Player.User!.Email,
                        0,
                        r.Player.Gender,
                        r.Partner == null
                            ? null
                            : new LeagueJoinRequestPartner(
                                r.Partner.Id,
                                r.Partner.Name,
                                r.Partner.User != null ? r.Partner.User.Email : null,
                                0,
                                r.Partner.Gender),
                        r.Status,
                        r.RequestedAt,
                        r.DecidedAt))
                    .ToList(),
                l.Teams
                    .OrderBy(t => t.CreatedAt)
                    .ThenBy(t => t.Id)
                    .Select(t => new LeagueTeamSummary(
                        t.Id,
                        t.Members.OrderBy(m => m.JoinedAt).ThenBy(m => m.PlayerId).Select(m => m.PlayerId).ToList(),
                        0,
                        null,
                        null,
                        t.WithdrawnAt != null,
                        db.WithdrawalRequests
                            .Where(r => r.TeamId == t.Id && r.Status == WithdrawalStatus.PartnerLeaving)
                            .Select(r => r.PlayerId)
                            .FirstOrDefault()))
                    .ToList(),
                l.Stages
                    .OrderByDescending(s => s.Number)
                    .Select(s => new LeagueStageSummary(s.Number, s.StartDate, s.EndDate))
                    .FirstOrDefault(),
                Array.Empty<LeagueManagerSummary>(),
                false,
                db.WithdrawalRequests
                    .Where(r => r.LeagueId == l.Id && r.Status == WithdrawalStatus.Pending)
                    .OrderBy(r => r.RequestedAt)
                    .Select(r => new LeagueWithdrawalSummary(r.Id, r.TeamId, r.Player != null ? r.Player.Name : "", r.RequestedAt, r.PlayerId))
                    .ToList()))
            .AsSplitQuery()
            .SingleOrDefaultAsync(cancellationToken);
}
