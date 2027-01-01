using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Notifications.Contracts;

namespace SocialTennis.Api.Features.Notifications;

public static class GetNotificationPreference
{
    public static async Task<Results<Ok<GetNotificationPreferenceResponse>, NotFound>> HandleAsync(
        ClaimsPrincipal user, TennisDbContext db, CancellationToken cancellationToken)
    {
        var userId = user.UserId();
        var isAdmin = user.IsInRole(SessionRoles.Admin);
        var roles = db.ClubRoles.Where(r => r.UserId == userId);
        // Nothing in the group goes to a Coaching manager.
        var runs = roles.Where(r => r.Kind != ClubRoleKind.CoachingManager);
        var off = await db.Users
            .Where(u => u.Id == userId)
            .Select(u => new
            {
                All = u.NotificationsOff,
                Groups = u.NotificationGroupsOff,
                u.ToldOfOwnChanges,
                ActsAsManager = isAdmin || roles.Any(),
                Manages = isAdmin || runs.Any(),
                // A League's requests (LeagueRequestWaiting) aren't pushed; what the others hear of is (Notifications:Routes).
                Pushed = isAdmin || runs.Any(r => r.Kind != ClubRoleKind.LeagueManager),
            })
            .SingleOrDefaultAsync(cancellationToken);
        return off is null
            ? TypedResults.NotFound()
            : TypedResults.Ok(new GetNotificationPreferenceResponse(
                !off.All,
                !off.Groups.HasFlag(NotificationGroups.Games),
                !off.Groups.HasFlag(NotificationGroups.Socials),
                !off.Groups.HasFlag(NotificationGroups.Leagues),
                off.Manages ? !off.Groups.HasFlag(NotificationGroups.Managing) : null,
                off.Pushed,
                off.ActsAsManager ? off.ToldOfOwnChanges : null));
    }
}
