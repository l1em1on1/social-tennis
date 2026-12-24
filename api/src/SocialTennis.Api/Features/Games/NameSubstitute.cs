using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Games.Contracts;
using SocialTennis.Api.Membership;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Games;

/// <summary>
/// Names, or changes, who stands in for a regular Player in one League Game: a Player on
/// that Side, the Acting Player in the route, or a manager of the League (<see cref="NameSubstituteAsManager"/>). It stands at once, with nothing to accept; the Team is unchanged for every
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
/// <item>A regular whose Team has withdrawn: 409 <c>team-withdrawn</c>. Its Games aren't played by Substitutes.</item>
/// <item>A Substitute already in the Game, on either Side, as a regular or standing in for someone else: 409
/// <c>already-in-game</c>.</item>
/// <item>A Substitute who isn't an active member of the League's Club: 400 under <c>substituteId</c>.</item>
/// </list>
/// </remarks>
public static class NameSubstitute
{
    public static async Task<Results<NoContent, NotFound, ValidationProblem, ProblemHttpResult>> HandleAsync(
        Guid gameId,
        Guid? playerId,
        Guid replacedPlayerId,
        NameSubstituteRequest request,
        ClaimsPrincipal user,
        TennisDbContext db,
        ManagerAccess access,
        Notifier notifier,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        var userId = user.UserId();
        if (playerId is { } acting && !await HeldPlayers.IsHeldByAsync(db, acting, userId, cancellationToken))
        {
            return TypedResults.NotFound();
        }

        if (await LockedGame.LeagueOfAsync(db, gameId, cancellationToken) is not { } leagueId)
        {
            return TypedResults.NotFound();
        }

        await using var transaction = await LeagueResultsLock.BeginAsync(db, leagueId, cancellationToken);
        var (game, lineup, notFound, refusal) = await Substitutions.CheckAsync(
            db, access, user, gameId, playerId, replacedPlayerId, cancellationToken);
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

        if (!await ClubMembers.Active(db).AnyAsync(m => m.ClubId == game.ClubId && m.PlayerId == request.SubstituteId, cancellationToken))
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

        // Nobody yet, for a new row.
        var before = named.SubstitutePlayerId;
        named.SubstitutePlayerId = request.SubstituteId;
        named.NamedByPlayerId = playerId;
        named.NamedByUserId = userId;
        named.NamedAt = clock.GetUtcNow();
        await db.SaveChangesAsync(cancellationToken);
        if (before != request.SubstituteId)
        {
            await Substitutions.TakeBackNewsAsync(db, [gameId], [before, request.SubstituteId], cancellationToken);
        }

        await transaction.CommitAsync(cancellationToken);
        if (before != request.SubstituteId)
        {
            if (before != Guid.Empty)
            {
                notifier.Raise(new SubstituteNotNeeded(gameId, before), NotificationAudience.HoldersOf([before], game.ClubId, userId));
            }

            // Last, so a phone holding both keeps this one.
            notifier.Raise(
                new SubstituteNamed(gameId, request.SubstituteId, replacedPlayerId),
                NotificationAudience.HoldersOf([request.SubstituteId], game.ClubId, userId));
        }

        return TypedResults.NoContent();
    }
}
