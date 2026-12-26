using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Access;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Games.Contracts;

namespace SocialTennis.Api.Features.Games;

/// <summary>One Player answers for their side. They may still confirm a Score their side queried.</summary>
public static class ConfirmScore
{
    public static async Task<Results<NoContent, NotFound, ValidationProblem, ProblemHttpResult>> HandleAsync(
        Guid gameId,
        Guid playerId,
        ConfirmScoreRequest request,
        ClaimsPrincipal user,
        TennisDbContext db,
        ManagerAccess access,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        var now = clock.GetUtcNow();
        await using var answering = await ScoreConfirmations.StartAsync(
            db, access, user, gameId, playerId, request.Version, accepting: false, now, cancellationToken);
        if (answering.Refused is { } refused)
        {
            return refused;
        }

        if (answering is not { Game: { } game, Confirmation: { } confirmation })
        {
            return TypedResults.NotFound();
        }

        confirmation.Agree(playerId, now);
        await db.SaveChangesAsync(cancellationToken);
        await ScoreConfirmations.TakeBackNewsAsync(db, gameId, cancellationToken);
        await game.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
