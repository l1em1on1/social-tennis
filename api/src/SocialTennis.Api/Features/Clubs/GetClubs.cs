using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Clubs.Contracts;

namespace SocialTennis.Api.Features.Clubs;

/// <summary>The Clubs the caller has any standing in, and what they may do in each; every Club, for an Admin (ADR-0034).</summary>
public static class GetClubs
{
    public static async Task<GetClubsResponse> HandleAsync(
        ClaimsPrincipal user,
        ManagerAccess access,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        var clubs = (await access.ClubsAsync(user, cancellationToken))
            .Select(c => new ClubSummary(c.ClubId, c.Name, c.CanManage, c.CanCreateLeagues, c.CanCreateSocials, ClubCalendar.Today(c.TimeZone, clock)))
            .ToList();

        // Unpaged, so the count is the whole list, which is what PageInfo.Total
        // means. A paged list counts its query before the window, as
        // GetClubMembers does.
        return new GetClubsResponse(clubs, new PageInfo(clubs.Count));
    }
}
