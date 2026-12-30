using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.Socials;

/// <summary>One whom the Social's limits keep out may follow too, and hears of its weeks once they don't.</summary>
public static class SetSocialFollow
{
    public static async Task<Results<NoContent, NotFound>> HandleAsync(
        Guid socialId, Guid playerId, SetFollowRequest request, ClaimsPrincipal user, TennisDbContext db, CancellationToken cancellationToken)
    {
        await using var transaction = await SocialLock.BeginForOwnPlayerAsync(db, socialId, playerId, user.UserId(), cancellationToken);
        if (transaction is null
            || await db.Socials.SingleOrDefaultAsync(s => s.Id == socialId, cancellationToken) is not { } social
            || !await ClubMembers.Active(db).AnyAsync(m => m.ClubId == social.ClubId && m.PlayerId == playerId, cancellationToken))
        {
            return TypedResults.NotFound();
        }

        await SocialFollows.SetAsync(db, social, playerId, request.Following!.Value, cancellationToken);
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
