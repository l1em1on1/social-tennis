using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Games;

/// <summary>Allowed in a League that no longer allows Substitutes.</summary>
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
                NotificationAudience.HoldersOf([removed.PlayerId], outcome.Game!.ClubId, userId, asManager: playerId is null));
        }

        return TypedResults.NoContent();
    }
}
