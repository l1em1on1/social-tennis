using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Games.Contracts;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Games;

/// <summary>The side that entered the Score takes the other side's instead, which settles it.</summary>
public static class AcceptScore
{
    public static async Task<Results<NoContent, NotFound, ValidationProblem, ProblemHttpResult>> HandleAsync(
        Guid gameId,
        Guid playerId,
        AcceptScoreRequest request,
        ClaimsPrincipal user,
        TennisDbContext db,
        ManagerAccess access,
        Notifier notifier,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        var now = clock.GetUtcNow();
        await using var answering = await ScoreConfirmations.StartAsync(
            db, access, user, gameId, playerId, request.Version, accepting: true, now, cancellationToken);
        if (answering.Refused is { } refused)
        {
            return refused;
        }

        if (answering is not { Game: { } game, Lineup: { } lineup, Confirmation: { Proposed: { } proposed } confirmation })
        {
            return TypedResults.NotFound();
        }

        var score = await db.Scores.SingleAsync(s => s.GameId == gameId, cancellationToken);
        confirmation.Agree(playerId, now);
        var change = await GameScores.ChangeAsync(
            db, score, proposed, score.Version, ScoreChangeKind.Accepted, now, user.UserId(), playerId, cancellationToken);
        if (change.Refused is { } changed)
        {
            return changed;
        }

        await game.CommitAsync(cancellationToken);
        await GameScores.TellAsync(db, notifier, game, lineup, score.Version, user.UserId(), playerId, changed: true, cancellationToken);
        return TypedResults.NoContent();
    }
}
