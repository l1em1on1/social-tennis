using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Challenges;
using SocialTennis.Api.Membership;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Players;

/// <summary>
/// Coming back means asking again: an invite was used up when it let the Player in. They keep their Teams' places in
/// the Club's Leagues, but no longer see those Leagues.
/// </summary>
public static class LeaveClub
{
    public static async Task<Results<NoContent, NotFound>> HandleAsync(
        Guid playerId,
        Guid clubId,
        ClaimsPrincipal user,
        TennisDbContext db,
        Notifier notifier,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        var userId = user.UserId();
        var email = await db.Players
            .Where(p => p.Id == playerId && p.UserId == userId)
            .Select(p => p.User!.Email)
            .SingleOrDefaultAsync(cancellationToken);
        if (email is null)
        {
            return TypedResults.NotFound();
        }

        await using var transaction = await ClubAdmission.LockEmailAsync(db, email, cancellationToken);
        var challenges = await LeftChallenge.CancelAsync(db, [playerId], clubId, clock.GetUtcNow(), cancellationToken);
        await ClubMembers.RemoveAsync(db, clubId, playerId, cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        LeftChallenge.Raise(notifier, challenges, userId);
        return TypedResults.NoContent();
    }
}
