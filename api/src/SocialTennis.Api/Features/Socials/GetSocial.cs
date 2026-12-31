using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.Socials;

public static class GetSocial
{
    public static async Task<Results<Ok<GetSocialResponse>, NotFound>> HandleAsync(
        Guid socialId,
        ClaimsPrincipal user,
        TennisDbContext db,
        ManagerAccess access,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        var now = clock.GetUtcNow();
        var schedule = await SocialSchedule.ReadAsync(db, socialId, WeekRows.Around(now), cancellationToken);
        if (schedule is null)
        {
            return TypedResults.NotFound();
        }

        var social = schedule.Social;
        var runsClub = await access.RunsClubAsync(user, social.ClubId, cancellationToken);
        var runs = await access.RunsSocialAsync(user, socialId, cancellationToken);
        // Those it's given to who hold the role, so run it: the others get it back with the role.
        var members = ClubMembers.Active(db);
        var managers = await db.SocialManagers
            .Where(m => m.SocialId == socialId
                && db.ClubRoles.Any(r => r.ClubId == social.ClubId && r.UserId == m.UserId && r.Kind == ClubRoleKind.SocialManager))
            .OrderBy(m => m.AssignedAt)
            .ThenBy(m => m.UserId)
            .Select(m => new SocialManagerSummary(
                m.UserId,
                members
                    .Where(c => c.ClubId == social.ClubId && c.Player.UserId == m.UserId)
                    .OrderBy(c => c.Player.CreatedAt)
                    .ThenBy(c => c.PlayerId)
                    .Select(c => c.Player.Name)
                    .FirstOrDefault(),
                runsClub ? m.User.Email : null))
            .ToListAsync(cancellationToken);
        var userId = user.UserId();
        var ratings = await db.SocialRatings
            .Where(r => r.SocialId == socialId && r.Social.KeepScores && (runs || r.Social.ShowRatingsToMembers) && r.Membership.Player.UserId == userId)
            .OrderBy(r => r.Membership.Player.CreatedAt)
            .ThenBy(r => r.PlayerId)
            .Select(r => new YourSocialRating(r.PlayerId, r.Membership.Player.Name, r.Rating, r.Games))
            .ToListAsync(cancellationToken);
        var yours = await members
            .Where(m => m.ClubId == social.ClubId && m.Player.UserId == userId)
            .OrderBy(m => m.Player.CreatedAt)
            .ThenBy(m => m.PlayerId)
            .Select(m => new
            {
                m.Level,
                m.Player.Gender,
                Invited = db.SocialInvitations.Any(i => i.SocialId == socialId && i.PlayerId == m.PlayerId),
                Follow = new YourSocialFollow(
                    m.PlayerId, m.Player.Name, db.SocialFollows.Any(f => f.SocialId == socialId && f.PlayerId == m.PlayerId && f.Following)),
            })
            .ToListAsync(cancellationToken);
        var next = schedule.Weeks.Next(now);
        var clashes = runs ? await CourtClashes.OfSocialAsync(db, access, user, social, schedule.Courts, cancellationToken) : [];

        return TypedResults.Ok(new GetSocialResponse(
            social.Id,
            social.ClubId,
            social.Club.Name,
            social.Name,
            social.Weekday,
            social.StartTime,
            social.EndTime,
            social.RoundMinutes,
            SocialCourt.OfSocial(social, schedule.Courts),
            clashes,
            social.Format,
            social.RiverStart,
            social.Singles,
            social.MinLevel,
            social.MaxLevel,
            social.Gender,
            social.InvitationOnly,
            social.KeepScores,
            social.RatingWeight,
            social.DrawsUseSocialRating,
            social.ShowRatingsToMembers,
            social.FirstDate,
            social.EndedAt,
            next is null ? null : SocialSessionSummary.Of(next, schedule.Courts, runs),
            managers,
            ratings,
            [.. yours.Where(p => p.Follow.Following || social.KeepsOut(p.Level, p.Gender, p.Invited) is null).Select(p => p.Follow)],
            runs,
            runsClub,
            await db.PastResultsUploads.AnyAsync(u => u.SocialId == socialId && u.SavedAt != null, cancellationToken)));
    }
}
