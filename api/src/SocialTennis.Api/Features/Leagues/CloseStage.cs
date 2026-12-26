using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Leagues.Contracts;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>
/// The request says what the Manager confirmed, so nobody moves on a result they didn't see: a 409 once the Standings,
/// or the Teams waiting, no longer match it.
/// </summary>
public static class CloseStage
{
    public static async Task<Results<NoContent, NotFound, ValidationProblem, ProblemHttpResult>> HandleAsync(
        Guid leagueId,
        CloseStageRequest request,
        ClaimsPrincipal user,
        TennisDbContext db,
        Notifier notifier,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        var closed = await StageClose.CloseAsync(
            db, leagueId, request.Divisions, request.Joining, request.NextStartDate, request.NextEndDate, clock, cancellationToken,
            replacements: request.Replacements);
        closed.Opened?.Raise(notifier, user.UserId());
        return closed.Refusal switch
        {
            CloseRefusal.None => TypedResults.NoContent(),
            CloseRefusal.NotFound => TypedResults.NotFound(),
            CloseRefusal.AlreadyClosed => StageClose.AlreadyClosed(),
            CloseRefusal.QueueNotEmpty or CloseRefusal.TiesOpen => StageClose.QueueNotEmpty(),
            CloseRefusal.ScoresQueried => StageClose.ScoresQueried(),
            CloseRefusal.PartnersLeaving => PartnerSwaps.PartnerLeaving(),
            CloseRefusal.StandingsChanged => StageClose.StandingsChanged(),
            CloseRefusal.LeagueChanged => StageClose.LeagueChanged(),
            _ => TypedResults.ValidationProblem(closed.Errors!),
        };
    }
}
