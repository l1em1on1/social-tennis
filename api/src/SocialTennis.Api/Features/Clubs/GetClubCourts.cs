using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Clubs.Contracts;

namespace SocialTennis.Api.Features.Clubs;

/// <summary>Closed ones too. Members see no closures; those who pick courts get the ones that aren't over.</summary>
public static class GetClubCourts
{
    public static async Task<Results<Ok<GetClubCourtsResponse>, NotFound>> HandleAsync(
        Guid clubId,
        ClaimsPrincipal user,
        TennisDbContext db,
        ManagerAccess access,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        var timeZone = await db.Clubs.Where(c => c.Id == clubId).Select(c => c.TimeZone).SingleOrDefaultAsync(cancellationToken);
        if (timeZone is null)
        {
            return TypedResults.NotFound();
        }

        var picks = await access.SocialCreatorAsync(user, clubId, cancellationToken) == ManagerAnswer.Allowed;
        var today = ClubCalendar.Today(timeZone, clock);
        var courts = await db.Courts
            .Where(c => c.ClubId == clubId)
            .OrderBy(c => c.Number)
            .Select(c => new ClubCourt(
                c.Id,
                c.Number,
                c.Surface,
                c.Lights,
                c.Closures
                    .Where(closure => picks && (closure.LastDay == null || closure.LastDay >= today))
                    .OrderBy(closure => closure.FirstDay)
                    .ThenBy(closure => closure.Id)
                    .Select(closure => new ClubCourtClosure(closure.Id, closure.FirstDay, closure.LastDay))
                    .ToList()))
            .ToListAsync(cancellationToken);
        return TypedResults.Ok(new GetClubCourtsResponse(courts, new PageInfo(courts.Count)));
    }
}
