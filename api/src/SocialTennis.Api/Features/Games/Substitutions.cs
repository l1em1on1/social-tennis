using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Games;

/// <summary>
/// Naming and removing read this under the League's results lock, so "closed once scored" can't race a Score being
/// entered. A regular who is replaced may still act; a Substitute, who isn't a regular, may not.
/// </summary>
public static class Substitutions
{
    public sealed record GameFacts(Guid LeagueId, Guid ClubId, bool Allowed, bool Scored, bool Closed, bool NotPlayed);

    public sealed record Outcome(GameFacts? Game, GameLineup? Lineup, bool NotFound = false, ProblemHttpResult? Refusal = null);

    /// <summary>
    /// ActingPlayerId is one the User holds, already checked, or null for a Manager. ReplacedPlayerId is null to list
    /// who could stand in for any regular.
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
    /// Before the change that makes it untrue is committed, since the next news never reaches the User who made it.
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
