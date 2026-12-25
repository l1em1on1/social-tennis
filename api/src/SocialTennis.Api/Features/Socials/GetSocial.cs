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

/// <summary>
/// One Social: its settings and its next week, for its Club's members, Social managers and managers. It names
/// the Social managers who run it, by their Player in the Club, and gives their emails only to a manager of the Club,
/// who gives it and takes it from anyone, as its own managers do but themselves. Those who run it get the courts the
/// Club's other Socials have at its times (<see cref="CourtClashes"/>). A member gets their own Players' ratings in it, and their switch for its notifications.
/// </summary>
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
            .Where(r => r.SocialId == socialId && r.Social.KeepScores && r.Membership.Player.UserId == userId)
            .OrderBy(r => r.Membership.Player.CreatedAt)
            .ThenBy(r => r.PlayerId)
            .Select(r => new YourSocialRating(r.PlayerId, r.Membership.Player.Name, r.Rating, r.Games))
            .ToListAsync(cancellationToken);
        // On unless they turned it off, for whoever could be told: a User with no Player in the Club never is.
        var notificationsOn = await members.AnyAsync(m => m.ClubId == social.ClubId && m.Player.UserId == userId, cancellationToken)
            ? !await db.SocialMutes.AnyAsync(m => m.SocialId == socialId && m.UserId == userId, cancellationToken)
            : (bool?)null;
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
            social.FirstDate,
            social.EndedAt,
            next is null ? null : SocialSessionSummary.Of(next, schedule.Courts, runs),
            managers,
            ratings,
            notificationsOn,
            runs,
            runsClub));
    }
}
