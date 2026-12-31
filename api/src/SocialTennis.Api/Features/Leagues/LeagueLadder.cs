using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Leagues.Contracts;

namespace SocialTennis.Api.Features.Leagues;

internal static class LeagueLadder
{
    public static Task<bool> IsStartedAsync(TennisDbContext db, Guid leagueId, CancellationToken cancellationToken) =>
        db.Stages.AnyAsync(s => s.LeagueId == leagueId, cancellationToken);

    /// <summary>Such a Team stays together and in the League: leaving is a Withdrawal.</summary>
    public static async Task<bool> IsInPlayAsync(
        TennisDbContext db, Guid leagueId, Guid teamId, CancellationToken cancellationToken) =>
        await db.LadderPlaces.AnyAsync(p => p.LeagueId == leagueId && p.TeamId == teamId, cancellationToken)
        || await db.GameSides.AnyAsync(s => s.LeagueId == leagueId && s.TeamId == teamId, cancellationToken);

    public static async Task<List<LeagueStartPlayer>> UnpairedAsync(
        TennisDbContext db, Guid leagueId, LeagueType type, CancellationToken cancellationToken) =>
        LeagueFormat.Of(type).HasPartners
            ? await db.LeagueParticipants
                .Where(p => p.LeagueId == leagueId && p.TeamId == null)
                .OrderBy(p => p.JoinedAt)
                .ThenBy(p => p.PlayerId)
                .Select(p => new LeagueStartPlayer(p.PlayerId, p.Player.Name))
                .ToListAsync(cancellationToken)
            : [];

    public static ProblemHttpResult InPlay() =>
        Refusals.Conflict(RefusalCode.OnTheLadder, "The Team is on the ladder.");

    /// <summary>Null if it can, apart from who is in it. Knockout isn't built.</summary>
    public static async Task<ProblemHttpResult?> CannotStartAsync(
        TennisDbContext db, Guid leagueId, LeagueStructure structure, CancellationToken cancellationToken)
    {
        if (await IsStartedAsync(db, leagueId, cancellationToken))
        {
            return Refusals.Conflict(RefusalCode.AlreadyStarted, "The League has started.");
        }

        if (structure != LeagueStructure.Divisional)
        {
            return Refusals.Conflict(RefusalCode.KnockoutNotYet, "Starting a Knockout League isn't supported.");
        }

        return null;
    }

    public static ProblemHttpResult NotOnTheLadder() =>
        Refusals.Conflict(RefusalCode.NotOnTheLadder, "The Team isn't on the ladder.");

    public static ProblemHttpResult TeamWithdrawn() =>
        Refusals.Conflict(RefusalCode.TeamWithdrawn, "The Team has withdrawn.");

    public static ProblemHttpResult HasResults() =>
        Refusals.Conflict(RefusalCode.TeamHasResults, "The Team has a result this Stage.");

    /// <summary>A withdrawn Team doesn't count: it leaves at the close.</summary>
    public static ProblemHttpResult DivisionTooSmall(int division) =>
        Refusals.Conflict(RefusalCode.DivisionTooSmall, $"Division {division} would have fewer than two active Teams.");
}
