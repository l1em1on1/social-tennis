using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Socials.Contracts;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// The signed-in User turns one Social's own notifications off, or on again (<see cref="Domain.SocialMute"/>), for every
/// Player they hold: whether they're told when a week of it opens for replies, or needs players. News of a week they're on the list for
/// still comes, by their switch for Socials.
/// </summary>
public static class SetSocialNotifications
{
    public static async Task<NoContent> HandleAsync(
        Guid socialId, SetSocialNotificationsRequest request, ClaimsPrincipal user, TennisDbContext db, CancellationToken cancellationToken)
    {
        var userId = user.UserId();
        if (request.On!.Value)
        {
            await db.SocialMutes.Where(m => m.SocialId == socialId && m.UserId == userId).ExecuteDeleteAsync(cancellationToken);
        }
        else
        {
            // One statement, so two taps at once leave one row.
            await db.Database.ExecuteSqlAsync(
                $"""INSERT INTO "SocialMutes" ("SocialId", "UserId") VALUES ({socialId}, {userId}) ON CONFLICT DO NOTHING""",
                cancellationToken);
        }

        return TypedResults.NoContent();
    }
}
