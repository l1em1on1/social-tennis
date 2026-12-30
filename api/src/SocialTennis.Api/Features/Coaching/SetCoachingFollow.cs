using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.Coaching;

public static class SetCoachingFollow
{
    public static async Task<Results<NoContent, NotFound>> HandleAsync(
        Guid clubId,
        Guid sessionId,
        Guid playerId,
        SetFollowRequest request,
        ClaimsPrincipal user,
        TennisDbContext db,
        CancellationToken cancellationToken)
    {
        await using var transaction = await CoachingLock.BeginForOwnPlayerAsync(db, sessionId, playerId, user.UserId(), cancellationToken);
        if (transaction is null
            || !await ClubMembers.Active(db).AnyAsync(m => m.ClubId == clubId && m.PlayerId == playerId, cancellationToken)
            || await CoachingTimetable.SessionAsync(db, clubId, sessionId, cancellationToken) is not { } session)
        {
            return TypedResults.NotFound();
        }

        await CoachingFollows.SetAsync(db, session, playerId, request.Following!.Value, cancellationToken);
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
