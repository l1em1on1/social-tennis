using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Leagues.Contracts;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>
/// The rules about a League's ladder that other endpoints share (#7): whether
/// the League has started, whether it can, and which Teams the ladder fixes.
/// </summary>
internal static class LeagueLadder
{
    /// <summary>A League has started once its first Stage is open.</summary>
    public static Task<bool> IsStartedAsync(TennisDbContext db, Guid leagueId, CancellationToken cancellationToken) =>
        db.Stages.AnyAsync(s => s.LeagueId == leagueId, cancellationToken);

    /// <summary>
    /// Whether a Team is on the League's ladder, or in one of its Games. Such a
    /// Team stays together and in the League: leaving is a Withdrawal (#21).
    /// Teams the Manager left out, or that came in after the start, aren't.
    /// </summary>
    public static async Task<bool> IsInPlayAsync(
        TennisDbContext db, Guid leagueId, Guid teamId, CancellationToken cancellationToken) =>
        await db.LadderPlaces.AnyAsync(p => p.LeagueId == leagueId && p.TeamId == teamId, cancellationToken)
        || await db.GameSides.AnyAsync(s => s.LeagueId == leagueId && s.TeamId == teamId, cancellationToken);

    /// <summary>
    /// A doubles League's Players still without a partner, whom starting it
    /// removes (owner, 2026-11-20). None in other Leagues.
    /// </summary>
    public static async Task<List<LeagueStartPlayer>> UnpairedAsync(
        TennisDbContext db, Guid leagueId, LeagueType type, CancellationToken cancellationToken) =>
        type.TeamSize() != 2
            ? []
            : await db.LeagueParticipants
                .Where(p => p.LeagueId == leagueId && p.TeamId == null)
                .OrderBy(p => p.JoinedAt)
                .ThenBy(p => p.PlayerId)
                .Select(p => new LeagueStartPlayer(p.PlayerId, p.Player.Name))
                .ToListAsync(cancellationToken);

    /// <summary>The 409 for breaking up, or removing a Player of, a Team in play.</summary>
    public static ProblemHttpResult InPlay() =>
        TypedResults.Problem(
            statusCode: StatusCodes.Status409Conflict,
            type: "on-the-ladder",
            title: "This Team is on the League's ladder.",
            detail: "Once the League has started, a Team on its ladder stays together and in the League. While it's still playing, withdraw it to take it out: it leaves the ladder at the close, or a replacement the Manager names takes its place (always, in Foursomes). When one Player of a doubles Team leaves, swap in a new partner instead.");

    /// <summary>
    /// Why this League can't start, or null if it can (apart from who is in
    /// it): a League starts once, and only a Divisional League can start for
    /// now (Knockout is #12).
    /// </summary>
    public static async Task<ProblemHttpResult?> CannotStartAsync(
        TennisDbContext db, Guid leagueId, LeagueStructure structure, LeagueType type, CancellationToken cancellationToken)
    {
        if (await IsStartedAsync(db, leagueId, cancellationToken))
        {
            return TypedResults.Problem(
                statusCode: StatusCodes.Status409Conflict,
                type: "already-started",
                title: "This League has already started.");
        }

        if (structure != LeagueStructure.Divisional)
        {
            return TypedResults.Problem(
                statusCode: StatusCodes.Status409Conflict,
                type: "knockout-not-yet",
                title: "A Knockout League can't start yet.",
                detail: "Starting a Knockout League, with its Bracket, is still to be built.");
        }

        return null;
    }

    /// <summary>A mid-Stage move (#10) of a Team that isn't on the current ladder.</summary>
    public static ProblemHttpResult NotOnTheLadder() =>
        TypedResults.Problem(
            statusCode: StatusCodes.Status409Conflict,
            type: "not-on-the-ladder",
            title: "This Team isn't on the ladder this Stage.",
            detail: "The Manager adds it when the Stage closes.");

    /// <summary>A mid-Stage move (#10) of a Team that has withdrawn (#21): it stays in its place until the close.</summary>
    public static ProblemHttpResult TeamWithdrawn() =>
        TypedResults.Problem(
            statusCode: StatusCodes.Status409Conflict,
            type: "team-withdrawn",
            title: "This Team has withdrawn, so it can't move.",
            detail: "A withdrawn Team stays in its place until the Stage closes, then leaves the ladder or a replacement takes its place.");

    /// <summary>A mid-Stage move (#10) of a Team with a Score this Stage: results stay where they were played.</summary>
    public static ProblemHttpResult HasResults() =>
        TypedResults.Problem(
            statusCode: StatusCodes.Status409Conflict,
            type: "team-has-results",
            title: "This Team has a result this Stage, so it can't move now.",
            detail: "Results stay where they were played: it moves at the close instead.");

    /// <summary>
    /// A mid-Stage move (#10) out of a Division with two Teams still playing, which would leave it one: a withdrawn
    /// Team (#21) doesn't count, since it leaves at the close.
    /// </summary>
    public static ProblemHttpResult DivisionTooSmall(int division) =>
        TypedResults.Problem(
            statusCode: StatusCodes.Status409Conflict,
            type: "division-too-small",
            title: $"Division {division} would be left with one Team still playing.",
            detail: "A Division keeps at least two Teams that haven't withdrawn.");
}
