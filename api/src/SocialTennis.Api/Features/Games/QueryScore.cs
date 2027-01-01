using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Games.Contracts;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Games;

/// <summary>
/// One Player answers for their side with the Score they have. The one entered goes on counting until its side accepts
/// theirs, or a Manager decides. Querying again replaces what their side said before.
/// </summary>
public static class QueryScore
{
    public static async Task<Results<NoContent, NotFound, ValidationProblem, ProblemHttpResult>> HandleAsync(
        Guid gameId,
        Guid playerId,
        QueryScoreRequest request,
        ClaimsPrincipal user,
        TennisDbContext db,
        ManagerAccess access,
        Notifier notifier,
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

        if (answering is not { Game: { } game, Lineup: { } lineup, Confirmation: { } confirmation })
        {
            return TypedResults.NotFound();
        }

        var today = ClubCalendar.Today(game.TimeZone, clock);
        var (winner, errors) = GameScores.Check(game.ScoreFormat, game.StageNumber, game.StageStart, today, request);
        var proposed = GameScores.ValueOf(request, winner);
        var score = await db.Scores.AsNoTracking().SingleAsync(s => s.GameId == gameId, cancellationToken);
        if (errors.Count == 0 && ScoreValue.Of(score).IsSameAs(proposed))
        {
            errors["sets"] = new FieldProblem(FieldErrorCode.SameScore, "That's the score they entered. If it's right, confirm it.");
        }

        if (errors.Count > 0)
        {
            return FieldErrors.Problem(errors);
        }

        confirmation.Query(playerId, proposed, request.Note, now);
        await db.SaveChangesAsync(cancellationToken);
        await ScoreConfirmations.TakeBackNewsAsync(db, gameId, cancellationToken);
        await game.CommitAsync(cancellationToken);
        notifier.Raise(
            new ScoreQueried(gameId, confirmation.Version, playerId),
            NotificationAudience.HoldersOf(lineup.OnSide(3 - confirmation.AskedSide), game.ClubId, user.UserId(), asManager: false));
        return TypedResults.NoContent();
    }
}
