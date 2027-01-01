using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Games.Contracts;
using SocialTennis.Api.Features.Leagues;
using SocialTennis.Api.Membership;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Games;

/// <summary>It stands at once, with nothing to accept. Who may and when are <see cref="Substitutions"/>'s.</summary>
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
            return LeagueLadder.TeamWithdrawn();
        }

        // A regular, the replaced Player too, or standing in for someone else. Naming the same one again changes
        // nothing.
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
                notifier.Raise(new SubstituteNotNeeded(gameId, before), NotificationAudience.HoldersOf([before], game.ClubId, userId, asManager: playerId is null));
            }

            notifier.Raise(
                new SubstituteNamed(gameId, request.SubstituteId, replacedPlayerId),
                NotificationAudience.HoldersOf([request.SubstituteId], game.ClubId, userId, asManager: playerId is null));
        }

        return TypedResults.NoContent();
    }
}
