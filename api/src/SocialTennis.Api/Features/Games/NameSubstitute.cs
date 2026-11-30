using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Games.Contracts;

namespace SocialTennis.Api.Features.Games;

/// <summary>
/// Names, or changes, who stands in for a regular Player in one League Game (#11; owner, 2026-11-28): a Player on
/// that Side, or a manager of the League. It stands at once, with nothing to accept; the Team is unchanged for every
/// other Game. Who may and when are <see cref="Substitutions"/>'s.
/// </summary>
/// <remarks>
/// <list type="bullet">
/// <item>An Acting Player the User doesn't hold, a Game they can't see, or a replaced Player who isn't one of the
/// Game's regulars: 404.</item>
/// <item>Not a regular on that Side (a Substitute included), or no Acting Player and not running the League: 403
/// <c>not-on-side</c>.</item>
/// <item>A Game with a Score, one whose Stage has closed, or one marked not played: 409 <c>already-scored</c>,
/// <c>stage-closed</c> or <c>not-played</c>.</item>
/// <item>A League that doesn't allow Substitutes: 409 <c>substitutes-off</c>. One already named still plays.</item>
/// <item>A regular whose Team has withdrawn (#21): 409 <c>team-withdrawn</c>. Its Games aren't played by Substitutes.</item>
/// <item>A Substitute already in the Game, on either Side, as a regular or standing in for someone else: 409
/// <c>already-in-game</c>.</item>
/// <item>A Substitute who isn't an active member of the League's Club: 400 under <c>substituteId</c>.</item>
/// </list>
/// </remarks>
public static class NameSubstitute
{
    public static async Task<Results<NoContent, NotFound, ValidationProblem, ProblemHttpResult>> HandleAsync(
        Guid gameId,
        Guid replacedPlayerId,
        NameSubstituteRequest request,
        ClaimsPrincipal user,
        TennisDbContext db,
        ManagerAccess access,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        var userId = user.UserId();
        if (request.PlayerId is { } acting && !await db.Players.AnyAsync(p => p.Id == acting && p.UserId == userId, cancellationToken))
        {
            return TypedResults.NotFound();
        }

        if (await GameScores.LeagueOfAsync(db, gameId, cancellationToken) is not { } leagueId)
        {
            return TypedResults.NotFound();
        }

        await using var transaction = await GameScores.LockResultsAsync(db, leagueId, cancellationToken);
        var (game, lineup, notFound, refusal) = await Substitutions.CheckAsync(
            db, access, user, gameId, request.PlayerId, replacedPlayerId, cancellationToken);
        if (notFound)
        {
            return TypedResults.NotFound();
        }

        if (refusal is not null)
        {
            return refusal;
        }

        if (!game!.Allowed)
        {
            return Substitutions.Off();
        }

        if (lineup!.Regulars.Single(e => e.PlayerId == replacedPlayerId).Withdrawn)
        {
            return Substitutions.TeamWithdrawn();
        }

        // Already in it: a regular (the replaced Player too), or standing in for someone else. Naming the same one again changes nothing.
        if (lineup.IsRegular(request.SubstituteId)
            || lineup.Plays.Any(e => e.PlayerId == request.SubstituteId && e.SubForPlayerId != replacedPlayerId))
        {
            return Substitutions.AlreadyInGame();
        }

        if (!await db.ClubMemberships.AnyAsync(
                m => m.ClubId == game.ClubId && m.PlayerId == request.SubstituteId && m.Status == ClubMembershipStatus.Active, cancellationToken))
        {
            return TypedResults.ValidationProblem(new Dictionary<string, string[]>
            {
                ["substituteId"] = ["Pick a member of the Club."],
            });
        }

        var named = await db.GameSubstitutes.SingleOrDefaultAsync(
            s => s.GameId == gameId && s.ReplacedPlayerId == replacedPlayerId, cancellationToken);
        if (named is null)
        {
            named = new GameSubstitute { LeagueId = game.LeagueId, GameId = gameId, ReplacedPlayerId = replacedPlayerId };
            db.GameSubstitutes.Add(named);
        }

        named.SubstitutePlayerId = request.SubstituteId;
        named.NamedByPlayerId = request.PlayerId;
        named.NamedByUserId = userId;
        named.NamedAt = clock.GetUtcNow();
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
