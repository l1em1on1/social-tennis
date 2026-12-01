using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Games;
using SocialTennis.Api.Features.Leagues.Contracts;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>
/// The League's Manager says a doubles Team's Player leaves at the close (#21 part 4; owner, 2026-11-28 and
/// 2026-12-01). The Team plays on with subs (#11) until then, and the Stage can't close until the Manager names the new
/// partner (<see cref="SwapPartner"/>) or withdraws the Team (<see cref="PartnerSwaps.LeavingAtCloseAsync"/>). Only in
/// a League that allows subs: without them the choices are to withdraw the Team or swap now.
/// </summary>
/// <remarks>
/// Recorded as the Team's withdrawal request, <see cref="WithdrawalStatus.PartnerLeaving"/>. When a Player of the
/// Team has asked to leave, that request becomes it, and it must name them; otherwise a new one is recorded that
/// nobody asked for, naming the Player who leaves, as a direct withdrawal is. Saying it again for the same Player
/// changes nothing.
/// <para>
/// Refusals: no such League or Team: 404. 409 <c>not-doubles</c>, <c>substitutes-off</c>, <c>already-withdrawn</c>,
/// <c>not-on-the-ladder</c>, <c>last-stage</c> (the League ends at this close, so no new partner would play),
/// <c>not-the-asker</c> (the other Player asked to leave) or <c>already-leaving</c> (the other Player leaves at the
/// close already). 400 under <c>playerId</c> for someone not in the Team.
/// </para>
/// </remarks>
public static class PartnerLeavesAtClose
{
    public static async Task<Results<NoContent, NotFound, ValidationProblem, ProblemHttpResult>> HandleAsync(
        Guid leagueId,
        Guid teamId,
        PartnerLeavesAtCloseRequest request,
        ClaimsPrincipal user,
        TennisDbContext db,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        await using var transaction = await LeagueEntry.LockLeagueAsync(db, leagueId, cancellationToken);
        await GameScores.TakeResultsLockAsync(db, leagueId, cancellationToken);
        var league = await db.Leagues.SingleOrDefaultAsync(l => l.Id == leagueId, cancellationToken);
        var team = await db.Teams.Include(t => t.Members).SingleOrDefaultAsync(t => t.Id == teamId && t.LeagueId == leagueId, cancellationToken);
        if (league is null || team is null)
        {
            return TypedResults.NotFound();
        }

        if (league.Type.TeamSize() != 2)
        {
            return PartnerSwaps.NotDoubles();
        }

        if (!league.SubstitutesAllowed)
        {
            return Substitutions.Off();
        }

        if (team.WithdrawnAt is not null)
        {
            return Withdrawals.AlreadyWithdrawn();
        }

        if (await Withdrawals.OpenStageWithAsync(db, leagueId, teamId, cancellationToken) is not { } stageId)
        {
            return Withdrawals.NotOnTheLadder();
        }

        if (team.Members.All(m => m.PlayerId != request.PlayerId))
        {
            return TypedResults.ValidationProblem(new Dictionary<string, string[]> { ["playerId"] = ["This Player isn't in the Team."] });
        }

        var stageEnd = await db.Stages.Where(s => s.Id == stageId).Select(s => s.EndDate).SingleAsync(cancellationToken);
        if (StageDates.Next(stageEnd, league.EndDate, league.StageLength) is null)
        {
            return TypedResults.Problem(
                statusCode: StatusCodes.Status409Conflict,
                type: "last-stage",
                title: "This is the League's last Stage.",
                detail: "The League ends at this close, so no new partner would play. Swap now, or withdraw the Team.");
        }

        var open = await db.WithdrawalRequests
            .Where(r => r.TeamId == teamId && (r.Status == WithdrawalStatus.Pending || r.Status == WithdrawalStatus.PartnerLeaving))
            .ToListAsync(cancellationToken);
        if (open.FirstOrDefault(r => r.Status == WithdrawalStatus.PartnerLeaving) is { } leaving)
        {
            return leaving.PlayerId == request.PlayerId
                ? TypedResults.NoContent()
                : TypedResults.Problem(
                    statusCode: StatusCodes.Status409Conflict,
                    type: "already-leaving",
                    title: "The Team's other Player leaves at the close already.");
        }

        var now = clock.GetUtcNow();
        var asked = open.SingleOrDefault(r => r.Status == WithdrawalStatus.Pending);
        if (asked is not null && asked.PlayerId is { } asker && asker != request.PlayerId)
        {
            return TypedResults.Problem(
                statusCode: StatusCodes.Status409Conflict,
                type: "not-the-asker",
                title: "The Team's other Player asked to leave.",
                detail: "Say they leave at the close, or decide their request.");
        }

        var record = asked ?? db.WithdrawalRequests.Add(new WithdrawalRequest
        {
            Id = Guid.NewGuid(),
            LeagueId = leagueId,
            TeamId = teamId,
            PlayerId = request.PlayerId,
            RequestedAt = now,
        }).Entity;
        record.Status = WithdrawalStatus.PartnerLeaving;
        record.DecidedAt = now;
        record.DecidedByUserId = user.UserId();
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
