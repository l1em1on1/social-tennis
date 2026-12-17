using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// The Socials tab, and Home's next social, in one read: every Social of each Club one of the signed-in User's Players
/// is a member of, as <see cref="GetClubSocials"/> lists them, an invitation-only one only for those it's for, with
/// each running one's next week as <see cref="GetSocialSession"/> gives it.
/// </summary>
public static class GetMemberSocials
{
    public static async Task<Ok<GetMemberSocialsResponse>> HandleAsync(
        ClaimsPrincipal user,
        TennisDbContext db,
        ManagerAccess access,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        var userId = user.UserId();
        var members = ClubMembers.Active(db);
        var clubs = await db.Clubs
            .Where(c => members.Any(m => m.ClubId == c.Id && m.Player.UserId == userId))
            .OrderBy(c => c.Name)
            .ThenBy(c => c.Id)
            .Select(c => new { c.Id, c.Name, c.TimeZone })
            .ToListAsync(cancellationToken);
        var clubIds = clubs.Select(c => c.Id).ToList();
        var socials = await ClubSocials.InOrder(access.SeenSocials(user, db.Socials.AsNoTracking().Where(s => clubIds.Contains(s.ClubId))))
            .ToListAsync(cancellationToken);
        var now = clock.GetUtcNow();
        var held = WeekRows.Around(now);
        var rows = (await held.Of(db.SocialSessions.AsNoTracking().Where(r => clubIds.Contains(r.Social.ClubId))).ToListAsync(cancellationToken))
            .ToLookup(r => r.SocialId);
        var courts = (await SocialSchedule.InClubs(db, clubIds).ToListAsync(cancellationToken)).ToLookup(c => c.ClubId);
        var runs = (await access.SocialsRunIn(user, clubIds).Select(s => s.Id).ToListAsync(cancellationToken)).ToHashSet();

        var timeZoneOf = clubs.ToDictionary(c => c.Id, c => c.TimeZone);
        var courtsOf = clubs.ToDictionary(c => c.Id, c => courts[c.Id].ToDictionary(court => court.Id));
        var nextOf = socials.ToDictionary(s => s.Id, s => new SocialWeeks(s, rows[s.Id], timeZoneOf[s.ClubId], courtsOf[s.ClubId], held).Next(now));

        // An ended Social comes without its week, even one still being played: the tab lists it with those ended, and
        // Home's card leaves it out.
        List<(Social Social, SocialWeek Week)> running =
            [.. socials.Where(s => s.EndedAt is null && nextOf[s.Id] is not null).Select(s => (s, nextOf[s.Id]!))];
        var stored = await SocialWeekView.ReadAsync(db, user, running, cancellationToken);
        var weeks = running.ToDictionary(
            w => w.Social.Id,
            w => SocialWeekView.View(stored, w.Social, courtsOf[w.Social.ClubId], w.Week, runs.Contains(w.Social.Id), clashes: []));

        var read = clubs
            .Select(club => new MemberClubSocials(
                club.Id,
                club.Name,
                [
                    .. socials.Where(s => s.ClubId == club.Id).Select(s => new MemberSocial(
                        ClubSocials.Row(s, nextOf[s.Id], courtsOf[club.Id], runs.Contains(s.Id)),
                        weeks.GetValueOrDefault(s.Id))),
                ]))
            .ToList();
        return TypedResults.Ok(new GetMemberSocialsResponse(read, new PageInfo(read.Count)));
    }
}
