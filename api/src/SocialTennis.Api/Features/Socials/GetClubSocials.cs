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
/// Every Social of a Club (#15), for its members, its Social managers and its managers: who each is for, its next
/// week, and whether the caller runs it. Those running come first, by weekday, start and name; then those ended, the
/// latest first.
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

        var socials = await db.Socials.AsNoTracking().Where(s => s.ClubId == clubId).ToListAsync(cancellationToken);
        var rows = (await db.SocialSessions.AsNoTracking().Where(r => r.Social.ClubId == clubId).ToListAsync(cancellationToken))
            .ToLookup(r => r.SocialId);
        var runs = (await access.SocialsRunIn(user, clubId).Select(s => s.Id).ToListAsync(cancellationToken)).ToHashSet();
        var courts = await SocialSchedule.CourtsAsync(db, clubId, cancellationToken);
        var disabledAt = SocialWeeks.DisabledAt(courts.Values);
        var now = clock.GetUtcNow();

        var list = socials
            .OrderBy(s => s.EndedAt is not null)
            .ThenByDescending(s => s.EndedAt)
            .ThenBy(s => s.Weekday)
            .ThenBy(s => s.StartTime)
            .ThenBy(s => s.Name)
            .ThenBy(s => s.Id)
            .Select(s =>
            {
                var next = new SocialWeeks(s, rows[s.Id], timeZone, disabledAt).Next(now);
                return new ClubSocial(
                    s.Id,
                    s.Name,
                    s.Weekday,
                    s.StartTime,
                    s.EndTime,
                    SocialCourt.OfSocial(s, courts),
                    s.Format,
                    s.RiverStart,
                    s.Singles,
                    s.MinLevel,
                    s.MaxLevel,
                    s.Gender,
                    s.KeepScores,
                    s.EndedAt,
                    next is null ? null : SocialSessionSummary.Of(next, courts),
                    runs.Contains(s.Id));
            })
            .ToList();

        return TypedResults.Ok(new GetClubSocialsResponse(list, new PageInfo(list.Count)));
    }
}
