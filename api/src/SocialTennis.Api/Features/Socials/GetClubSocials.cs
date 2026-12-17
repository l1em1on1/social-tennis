using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// Every Social of a Club, for its members, its Social managers and its managers: who each is for, its next
/// week, and whether the caller runs it, in <see cref="ClubSocials"/>' order. An invitation-only one is left out
/// for whoever it isn't for (<see cref="ManagerAccess.SeenSocials"/>).
/// </summary>
public static class GetClubSocials
{
    public static async Task<Results<Ok<GetClubSocialsResponse>, NotFound>> HandleAsync(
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

        var socials = await ClubSocials.InOrder(access.SeenSocials(user, db.Socials.AsNoTracking().Where(s => s.ClubId == clubId)))
            .ToListAsync(cancellationToken);
        var now = clock.GetUtcNow();
        var held = WeekRows.Around(now);
        var rows = (await held.Of(db.SocialSessions.AsNoTracking().Where(r => r.Social.ClubId == clubId)).ToListAsync(cancellationToken))
            .ToLookup(r => r.SocialId);
        var runs = (await access.SocialsRunIn(user, [clubId]).Select(s => s.Id).ToListAsync(cancellationToken)).ToHashSet();
        var courts = await SocialSchedule.CourtsAsync(db, clubId, cancellationToken);

        var list = socials
            .Select(s => ClubSocials.Row(s, new SocialWeeks(s, rows[s.Id], timeZone, courts, held).Next(now), courts, runs.Contains(s.Id)))
            .ToList();

        return TypedResults.Ok(new GetClubSocialsResponse(list, new PageInfo(list.Count)));
    }
}
