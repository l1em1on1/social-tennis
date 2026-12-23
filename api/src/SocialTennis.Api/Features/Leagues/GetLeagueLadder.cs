using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Leagues.Contracts;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>
/// A League's ladder in its current Stage: the Divisions from the top,
/// each with its Teams and every Game between them, with its Score
/// once entered, and its Standings from those Scores. The Players in
/// the League see it while they're in its Club, whether or not they are on the ladder, and so do Managers.
/// </summary>
/// <remarks>
/// Anyone else gets a 404, as if the League weren't there (ADR-0017): a Player
/// who isn't in the League can't see its ladder or fixtures, and nor can one removed from its Club, or who left,
/// though their Team keeps its place. Before the start the ladder is empty and <c>stage</c> is null.
/// </remarks>
public static class GetLeagueLadder
{
    public static async Task<Results<Ok<GetLeagueLadderResponse>, NotFound>> HandleAsync(
        Guid leagueId,
        ClaimsPrincipal user,
        TennisDbContext db,
        ManagerAccess access,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        var userId = user.UserId();
        var members = ClubMembers.Active(db);
        var league = await db.Leagues
            .Where(l => l.Id == leagueId)
            .Select(l => new
            {
                l.Name,
                ClubName = l.Club.Name,
                l.Type,
                Setup = new LeagueSetup(
                    l.Structure, l.StartDate, l.EndDate, l.StageLength, l.StageRoll, l.ScoreFormat, l.DivisionSize, l.StandingsMode),
                l.Club.TimeZone,
                Yours = l.Participants
                    .Where(p => p.Player.UserId == userId && members.Any(m => m.ClubId == l.ClubId && m.PlayerId == p.PlayerId))
                    .Select(p => p.PlayerId)
                    .ToList(),
                Stage = l.Stages.OrderByDescending(s => s.Number).Select(s => new { s.Id, s.Number, s.StartDate, s.EndDate, Closed = s.ClosedAt != null }).FirstOrDefault(),
            })
            .SingleOrDefaultAsync(cancellationToken);
        var manages = league is not null && await access.RunsLeagueAsync(user, leagueId, cancellationToken);
        if (league is null || !(league.Yours.Count > 0 || manages))
        {
            return TypedResults.NotFound();
        }

        var managers = await LeagueManagerList.NamesAsync(db, leagueId, cancellationToken);

        if (league.Stage is null)
        {
            return TypedResults.Ok(new GetLeagueLadderResponse(
                leagueId, league.Name, league.ClubName, league.Type, null, [], false, new LadderAwaiting([], [], []), false, league.Yours, managers, manages, league.Setup));
        }

        var (divisions, awaiting, _) = await StageLadder.BuildAsync(db, league.Stage.Id, cancellationToken);
        if (league.Stage.Closed)
        {
            awaiting = new LadderAwaiting([], [], []);
        }

        return TypedResults.Ok(new GetLeagueLadderResponse(
            leagueId,
            league.Name,
            league.ClubName,
            league.Type,
            new LeagueStageSummary(league.Stage.Number, league.Stage.StartDate, league.Stage.EndDate),
            divisions,
            !league.Stage.Closed && StageDates.DeadlinePassed(league.Stage.EndDate, league.TimeZone, clock),
            awaiting,
            league.Stage.Closed,
            league.Yours,
            managers,
            manages,
            league.Setup));
    }
}
