using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// The Socials tab, and Home's next social, in one read: every Social of each Club one of the signed-in User's Players
/// is a member of, as <see cref="GetClubSocials"/> lists them, with each running one's next week as
/// <see cref="GetSocialSession"/> gives it.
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
        var clubs = await db.Clubs
            .Where(c => db.ClubMemberships.Any(m => m.ClubId == c.Id && m.Status == ClubMembershipStatus.Active && m.Player.UserId == userId))
            .OrderBy(c => c.Name)
            .ThenBy(c => c.Id)
            .Select(c => new { c.Id, c.Name, c.TimeZone })
            .ToListAsync(cancellationToken);
        var clubIds = clubs.Select(c => c.Id).ToList();
        var socials = (await db.Socials.AsNoTracking().Where(s => clubIds.Contains(s.ClubId)).ToListAsync(cancellationToken))
            .ToLookup(s => s.ClubId);
        var rows = (await db.SocialSessions.AsNoTracking().Where(r => clubIds.Contains(r.Social.ClubId)).ToListAsync(cancellationToken))
            .ToLookup(r => r.SocialId);
        var courts = (await db.Courts.AsNoTracking().Where(c => clubIds.Contains(c.ClubId)).ToListAsync(cancellationToken))
            .ToLookup(c => c.ClubId);
        var now = clock.GetUtcNow();

        var read = new List<MemberClubSocials>();
        foreach (var club in clubs)
        {
            var clubCourts = courts[club.Id].ToDictionary(c => c.Id);
            var runs = (await access.SocialsRunIn(user, club.Id).Select(s => s.Id).ToListAsync(cancellationToken)).ToHashSet();
            var listed = new List<MemberSocial>();
            foreach (var (social, next) in ClubSocials.InOrder(socials[club.Id], rows, club.TimeZone, clubCourts, now))
            {
                // An ended Social comes without its week, even one still being played: the tab lists it with those
                // ended, and Home's card leaves it out.
                var week = next is null || social.EndedAt is not null
                    ? null
                    : await SocialWeekView.ReadAsync(db, access, user, social, clubCourts, next, cancellationToken);
                listed.Add(new MemberSocial(ClubSocials.Row(social, next, clubCourts, runs.Contains(social.Id)), week));
            }

            read.Add(new MemberClubSocials(club.Id, club.Name, listed));
        }

        return TypedResults.Ok(new GetMemberSocialsResponse(read, new PageInfo(read.Count)));
    }
}
