using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Membership;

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
        await ClubMembers.RemoveAsync(db, clubId, playerId, cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
