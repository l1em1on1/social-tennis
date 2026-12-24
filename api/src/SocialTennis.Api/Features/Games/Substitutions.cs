using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Games;

/// <summary>
/// What naming, changing and removing a Substitute, and listing who could be one, share: who may, and when,
/// each refusal with its stable <c>type</c> (ADR-0017). Naming and removing read it under the League's results lock,
/// as a Score is, so "closed once scored" can't race a Score being entered. The list doesn't take the lock: naming
/// checks again.
/// </summary>
/// <remarks>
/// Who: the User acting as a regular Player of the Game on the replaced Player's Side (in singles themselves, in
/// doubles either of the Team, in Foursomes themselves or their partner for this Game), or acting as no Player
/// (<c>playerId</c> null) when they run the League, for any Game in it. A regular who is replaced may still act; a
/// Substitute, who isn't a regular, may not. When: until the Game has a Score, while its Stage is open and it isn't
/// marked not played.
/// </remarks>
public static class Substitutions
{
    /// <summary>The Game as naming a Substitute reads it.</summary>
    /// <param name="Allowed">Its League allows Substitutes.</param>
    public sealed record GameFacts(Guid LeagueId, Guid ClubId, bool Allowed, bool Scored, bool Closed, bool NotPlayed);

    /// <summary>What <see cref="CheckAsync"/> found: the Game and its lineup, or that it isn't there for them, or a refusal.</summary>
    public sealed record Outcome(GameFacts? Game, GameLineup? Lineup, bool NotFound = false, ProblemHttpResult? Refusal = null);

    /// <summary>
    /// Whether the User, acting as <paramref name="actingPlayerId"/> (one they hold, already checked) or as a Manager
    /// (null), may name or remove a Substitute for <paramref name="replacedPlayerId"/> (null: for any regular, to
    /// list who could stand in) now. Not found: no such Game, one the User can't see, or a replaced Player who
    /// isn't one of its regulars. Refused: 403 <c>not-on-side</c>, or 409 <c>already-scored</c>,
    /// <c>stage-closed</c> or <c>not-played</c>.
    /// </summary>
    public static async Task<Outcome> CheckAsync(
        TennisDbContext db,
        ManagerAccess access,
        ClaimsPrincipal user,
        Guid gameId,
        Guid? actingPlayerId,
        Guid? replacedPlayerId,
        CancellationToken cancellationToken)
    {
        var game = await db.Games
            .Where(g => g.Id == gameId)
            .Select(g => new GameFacts(
                g.LeagueId,
                g.Stage.League.ClubId,
                g.Stage.League.SubstitutesAllowed,
                g.Score != null,
                g.Stage.ClosedAt != null,
                g.VoidedAt != null))
            .SingleOrDefaultAsync(cancellationToken);
        if (game is null)
        {
            return new Outcome(null, null, NotFound: true);
        }

        var lineup = await GameLineups.OfAsync(db, gameId, cancellationToken);
        var viewer = await GameAccess.ViewerAsync(db, access, user, game.LeagueId, lineup, cancellationToken);
        if (!viewer.Sees || (replacedPlayerId is { } replaced && !lineup.IsRegular(replaced)))
        {
            return new Outcome(game, lineup, NotFound: true);
        }

        var side = replacedPlayerId is { } id ? lineup.RegularSideOf(id) : null;
        var may = actingPlayerId is { } acting
            ? viewer.ActsAs(acting) && lineup.RegularSideOf(acting) is { } own && (side is null || own == side)
            : viewer.RunsLeague;
        if (!may)
        {
            return new Outcome(game, lineup, Refusal: NotOnSide());
        }

        var refusal = game switch
        {
            { Scored: true } => Refusals.Conflict(RefusalCode.AlreadyScored, "This game has a score, so who played it is settled."),
            { Closed: true } => Refusals.Conflict(RefusalCode.StageClosed, "This game's Stage has closed, so it isn't played any more."),
            { NotPlayed: true } => Refusals.Conflict(RefusalCode.NotPlayed, "A manager marked this game as not played."),
            _ => null,
        };
        return new Outcome(game, lineup, Refusal: refusal);
    }

    /// <summary>
    /// Takes back what these Players were told of standing in for these Games, named or not needed: before the change
    /// that makes it untrue is committed, since the next news never reaches the User who made it.
    /// </summary>
    public static Task TakeBackNewsAsync(
        TennisDbContext db, IReadOnlyCollection<Guid> gameIds, IReadOnlyCollection<Guid> playerIds, CancellationToken cancellationToken) =>
        db.UserNotifications
            .Where(n => n.GameId != null && gameIds.Contains(n.GameId.Value) && n.PlayerId != null && playerIds.Contains(n.PlayerId.Value))
            .ExecuteDeleteAsync(cancellationToken);

    public static ProblemHttpResult NotOnSide() =>
        Refusals.Forbidden(
            RefusalCode.NotOnSide,
            "Only a Player on that side, or a manager of the League, can name a Substitute for them.");

    public static ProblemHttpResult Off() =>
        Refusals.Conflict(RefusalCode.SubstitutesOff, "This League doesn't allow Substitutes.");

    public static ProblemHttpResult TeamWithdrawn() =>
        Refusals.Conflict(
            RefusalCode.TeamWithdrawn,
            "Their Team has withdrawn from the League, so a Substitute doesn't play its games.");

    public static ProblemHttpResult AlreadyInGame() =>
        Refusals.Conflict(RefusalCode.AlreadyInGame, "They're already playing in this game.");
}
