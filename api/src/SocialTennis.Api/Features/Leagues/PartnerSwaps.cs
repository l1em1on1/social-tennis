using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>
/// It's the same Team: its place, results and Standings stay, and Games already scored keep who played them
/// (<see cref="GamePlayed"/>).
/// </summary>
internal static class PartnerSwaps
{
    /// <summary>
    /// Never on the League's last Stage: <see cref="PartnerLeavesAtClose"/> refuses there, and a Stage with one can't
    /// close.
    /// </summary>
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
        Refusals.Conflict(RefusalCode.NotDoubles, "The League isn't doubles.");

    public static ProblemHttpResult InATeam() =>
        Refusals.Conflict(RefusalCode.InATeam, "The new partner is in a Team of the League.");

    public static ProblemHttpResult InARequest() =>
        Refusals.Conflict(RefusalCode.InARequest, "The new partner is in a request to join.");

    public static ProblemHttpResult NotTheAsker() =>
        Refusals.Conflict(RefusalCode.NotTheAsker, "The request to leave is the Team's other Player's.");

    public static ProblemHttpResult AlreadyLeaving() =>
        Refusals.Conflict(RefusalCode.AlreadyLeaving, "The Team's other Player is already leaving at the close.");

    public static ProblemHttpResult PartnerLeaving() =>
        Refusals.Conflict(RefusalCode.PartnerLeaving, "A Team has a partner leaving at this close.");
}
