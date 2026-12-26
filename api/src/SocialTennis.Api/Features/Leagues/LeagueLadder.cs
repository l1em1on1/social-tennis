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
        Refusals.Conflict(
            RefusalCode.OnTheLadder,
            title: "This Team is on the League's ladder.",
            detail: "Once the League has started, a Team on its ladder stays together and in the League. While it's still playing, withdraw it to take it out: it leaves the ladder at the close, or a replacement the Manager names takes its place (always, in Foursomes). When one Player of a doubles Team leaves, swap in a new partner instead.");

    /// <summary>Null if it can, apart from who is in it. Knockout isn't built.</summary>
    public static async Task<ProblemHttpResult?> CannotStartAsync(
        TennisDbContext db, Guid leagueId, LeagueStructure structure, CancellationToken cancellationToken)
    {
        if (await IsStartedAsync(db, leagueId, cancellationToken))
        {
            return Refusals.Conflict(
                RefusalCode.AlreadyStarted,
                title: "This League has already started.");
        }

        if (structure != LeagueStructure.Divisional)
        {
            return Refusals.Conflict(
                RefusalCode.KnockoutNotYet,
                title: "A Knockout League can't start yet.",
                detail: "Starting a Knockout League, with its Bracket, is still to be built.");
        }

        return null;
    }

    public static ProblemHttpResult NotOnTheLadder() =>
        Refusals.Conflict(
            RefusalCode.NotOnTheLadder,
            title: "This Team isn't on the ladder this Stage.",
            detail: "The Manager adds it when the Stage closes.");

    public static ProblemHttpResult TeamWithdrawn() =>
        Refusals.Conflict(
            RefusalCode.TeamWithdrawn,
            title: "This Team has withdrawn, so it can't move.",
            detail: "A withdrawn Team stays in its place until the Stage closes, then leaves the ladder or a replacement takes its place.");

    public static ProblemHttpResult HasResults() =>
        Refusals.Conflict(
            RefusalCode.TeamHasResults,
            title: "This Team has a result this Stage, so it can't move now.",
            detail: "Results stay where they were played: it moves at the close instead.");

    /// <summary>A withdrawn Team doesn't count: it leaves at the close.</summary>
    public static ProblemHttpResult DivisionTooSmall(int division) =>
        Refusals.Conflict(
            RefusalCode.DivisionTooSmall,
            title: $"Division {division} would be left with one Team still playing.",
            detail: "A Division keeps at least two Teams that haven't withdrawn.");
}
