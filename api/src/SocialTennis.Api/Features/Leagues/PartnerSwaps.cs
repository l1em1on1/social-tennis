using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>
/// What the partner swap shares. When one Player of a doubles Team
/// leaves and the other stays, the Manager swaps in a new partner, now (<see cref="SwapPartner"/>) or at the close
/// (<see cref="PartnerLeavesAtClose"/>). It's the same Team: its place, results and Standings stay, Games already
/// scored keep who played them (<see cref="GamePlayed"/>), and the Player who left leaves the League.
/// </summary>
internal static class PartnerSwaps
{
    /// <summary>
    /// The Teams on each of <paramref name="stageIds"/>' ladders, by Stage, top first, not withdrawn, whose partner
    /// leaves at the close: the Stage can't close until the Manager names each one's new partner, takes it back or
    /// withdraws the Team. None once the Stage has closed: a request is the Team's, not the Stage's, and an earlier
    /// Stage closed without one.
    /// </summary>
    /// <remarks>
    /// Never on the League's last Stage: <see cref="PartnerLeavesAtClose"/> refuses there, and a Stage with one can't
    /// close, so none is carried on to it.
    /// </remarks>
    public static async Task<ILookup<Guid, Guid>> LeavingAtCloseAsync(
        TennisDbContext db, IReadOnlyCollection<Guid> stageIds, CancellationToken cancellationToken) =>
        (await db.LadderPlaces
            .Where(p => stageIds.Contains(p.StageId) && p.Stage.ClosedAt == null && p.Team.WithdrawnAt == null
                && db.WithdrawalRequests.Any(r => r.TeamId == p.TeamId && r.Status == WithdrawalStatus.PartnerLeaving))
            .OrderBy(p => p.Position)
            .Select(p => new { p.StageId, p.TeamId })
            .ToListAsync(cancellationToken))
        .ToLookup(p => p.StageId, p => p.TeamId);

    public static ProblemHttpResult NotDoubles() =>
        Refusals.Conflict(
            RefusalCode.NotDoubles,
            title: "Only a doubles Team changes partner.",
            detail: "In singles a Player who leaves withdraws; in Foursomes they're replaced at the close.");

    public static ProblemHttpResult InATeam() =>
        Refusals.Conflict(
            RefusalCode.InATeam,
            title: "The new partner is already in a Team of this League.",
            detail: "Choose someone in no Team, or unpair them first.");

    public static ProblemHttpResult InARequest() =>
        Refusals.Conflict(
            RefusalCode.InARequest,
            title: "The new partner is in a request to join this League.",
            detail: "Decide that request first.");

    public static ProblemHttpResult NotTheAsker() =>
        Refusals.Conflict(
            RefusalCode.NotTheAsker,
            title: "The Team's other Player asked to leave.",
            detail: "Name them instead, or decide their request first.");

    public static ProblemHttpResult AlreadyLeaving() =>
        Refusals.Conflict(
            RefusalCode.AlreadyLeaving,
            title: "The Team's other Player leaves at the close already.",
            detail: "Name them instead, or take that back first.");

    public static ProblemHttpResult PartnerLeaving() =>
        Refusals.Conflict(
            RefusalCode.PartnerLeaving,
            title: "A Team's partner leaves at this close.",
            detail: "Name each such Team's new partner, take back their leaving, or withdraw the Team, then close the Stage.");
}
