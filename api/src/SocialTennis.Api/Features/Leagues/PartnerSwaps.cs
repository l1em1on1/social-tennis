using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>
/// What the partner swap (#21 part 4; owner, 2026-11-28 and 2026-12-01) shares. When one Player of a doubles Team
/// leaves and the other stays, the Manager swaps in a new partner, now (<see cref="SwapPartner"/>) or at the close
/// (<see cref="PartnerLeavesAtClose"/>). It's the same Team: its place, results and Standings stay, Games already
/// scored keep who played them (<see cref="GamePlayed"/>), and the Player who left leaves the League.
/// </summary>
internal static class PartnerSwaps
{
    /// <summary>
    /// The Teams on <paramref name="stageId"/>'s ladder, not withdrawn, whose partner leaves at the close: the Stage
    /// can't close until the Manager names each one's new partner, takes it back or withdraws the Team. None once the
    /// Stage has closed: a request is the Team's, not the Stage's, and an earlier Stage closed without one.
    /// </summary>
    /// <remarks>
    /// Never on the League's last Stage: <see cref="PartnerLeavesAtClose"/> refuses there, and a Stage with one can't
    /// close, so none is carried on to it.
    /// </remarks>
    public static async Task<IReadOnlyList<Guid>> LeavingAtCloseAsync(TennisDbContext db, Guid stageId, CancellationToken cancellationToken)
    {
        if (!await db.Stages.AnyAsync(s => s.Id == stageId && s.ClosedAt == null, cancellationToken))
        {
            return [];
        }

        return await db.LadderPlaces
            .Where(p => p.StageId == stageId && p.Team.WithdrawnAt == null
                && db.WithdrawalRequests.Any(r => r.TeamId == p.TeamId && r.Status == WithdrawalStatus.PartnerLeaving))
            .OrderBy(p => p.Position)
            .Select(p => p.TeamId)
            .ToListAsync(cancellationToken);
    }

    public static ProblemHttpResult NotDoubles() =>
        TypedResults.Problem(
            statusCode: StatusCodes.Status409Conflict,
            type: "not-doubles",
            title: "Only a doubles Team changes partner.",
            detail: "In singles a Player who leaves withdraws; in Foursomes they're replaced at the close.");

    public static ProblemHttpResult InATeam() =>
        TypedResults.Problem(
            statusCode: StatusCodes.Status409Conflict,
            type: "in-a-team",
            title: "The new partner is already in a Team of this League.",
            detail: "Choose someone in no Team, or unpair them first.");

    public static ProblemHttpResult InARequest() =>
        TypedResults.Problem(
            statusCode: StatusCodes.Status409Conflict,
            type: "in-a-request",
            title: "The new partner is in a request to join this League.",
            detail: "Decide that request first.");

    public static ProblemHttpResult NotTheAsker() =>
        TypedResults.Problem(
            statusCode: StatusCodes.Status409Conflict,
            type: "not-the-asker",
            title: "The Team's other Player asked to leave.",
            detail: "Name them instead, or decide their request first.");

    public static ProblemHttpResult AlreadyLeaving() =>
        TypedResults.Problem(
            statusCode: StatusCodes.Status409Conflict,
            type: "already-leaving",
            title: "The Team's other Player leaves at the close already.",
            detail: "Name them instead, or take that back first.");

    public static ProblemHttpResult PartnerLeaving() =>
        TypedResults.Problem(
            statusCode: StatusCodes.Status409Conflict,
            type: "partner-leaving",
            title: "A Team's partner leaves at this close.",
            detail: "Name each such Team's new partner, take back their leaving, or withdraw the Team, then close the Stage.");
}
