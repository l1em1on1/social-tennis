using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Games;

/// <summary>
/// Takes a Substitute off a League Game, so the regular Player plays it again. The same who and when as naming
/// one (<see cref="NameSubstitute"/>), but allowed in a League that no longer allows Substitutes. Removing one that
/// isn't there changes nothing.
/// </summary>
/// <remarks>
/// <c>playerId</c> in the route is the Acting Player, a regular on the replaced Player's Side; none
/// (<see cref="RemoveSubstituteAsManager"/>), the User acts as a manager of the League. An Acting Player the User doesn't hold, a Game they can't see, or a replaced Player who
/// isn't one of its regulars: 404. Otherwise 403 <c>not-on-side</c>, or 409 <c>already-scored</c>,
/// <c>stage-closed</c> or <c>not-played</c>, as naming one.
/// </remarks>
public static class RemoveSubstitute
{
    public static async Task<Results<NoContent, NotFound, ProblemHttpResult>> HandleAsync(
        Guid gameId,
        Guid? playerId,
        Guid replacedPlayerId,
        ClaimsPrincipal user,
        TennisDbContext db,
        ManagerAccess access,
        Notifier notifier,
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
        var outcome = await Substitutions.CheckAsync(db, access, user, gameId, playerId, replacedPlayerId, cancellationToken);
        if (outcome.NotFound)
        {
            return TypedResults.NotFound();
        }

        if (outcome.Refusal is { } refusal)
        {
            return refusal;
        }

        await db.GameSubstitutes
            .Where(s => s.GameId == gameId && s.ReplacedPlayerId == replacedPlayerId)
            .ExecuteDeleteAsync(cancellationToken);
        var removed = outcome.Lineup!.Substitutes.SingleOrDefault(e => e.SubForPlayerId == replacedPlayerId);
        if (removed is not null)
        {
            await Substitutions.TakeBackNewsAsync(db, [gameId], [removed.PlayerId], cancellationToken);
        }

        await transaction.CommitAsync(cancellationToken);
        if (removed is not null)
        {
            notifier.Raise(
                new SubstituteNotNeeded(gameId, removed.PlayerId),
                NotificationAudience.HoldersOf([removed.PlayerId], outcome.Game!.ClubId, userId));
        }

        return TypedResults.NoContent();
    }
}
