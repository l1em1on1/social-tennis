using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Data;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Coaching;

public static class CancelCoachingWeek
{
    public static Task<Results<NoContent, NotFound, ProblemHttpResult>> HandleAsync(
        Guid clubId,
        Guid sessionId,
        DateOnly date,
        ClaimsPrincipal user,
        TennisDbContext db,
        Notifier notifier,
        TimeProvider clock,
        CancellationToken cancellationToken) =>
        CoachingCancellation.SetAsync(db, notifier, user, clubId, sessionId, date, cancelled: true, clock.GetUtcNow(), cancellationToken);
}
