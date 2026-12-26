using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Coaching.Contracts;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.Coaching;

/// <summary>The caller's Clubs that have any coaching.</summary>
public static class GetMemberCoaching
{
    public static async Task<Ok<GetMemberCoachingResponse>> HandleAsync(
        ClaimsPrincipal user, TennisDbContext db, TimeProvider clock, CancellationToken cancellationToken)
    {
        var userId = user.UserId();
        var members = ClubMembers.Active(db);
        var clubs = await db.Clubs
            .Where(c => members.Any(m => m.ClubId == c.Id && m.Player.UserId == userId)
                && (db.Coaches.Any(o => o.ClubId == c.Id) || db.CoachingSessions.Any(s => s.ClubId == c.Id && s.RemovedAt == null)))
            .OrderBy(c => c.Name)
            .ThenBy(c => c.Id)
            .Select(c => new { c.Id, c.Name, c.TimeZone })
            .ToListAsync(cancellationToken);
        var clubIds = clubs.Select(c => c.Id).ToList();
        var now = clock.GetUtcNow();
        var sessions = (await CoachingTimetable.Of(db, clubIds).AsNoTracking().ToListAsync(cancellationToken)).ToLookup(s => s.ClubId);
        var coaches = (await CoachingTimetable.CoachesOf(db, clubIds).AsNoTracking().ToListAsync(cancellationToken)).ToLookup(c => c.ClubId);
        // The day before as well, for a Club whose day is behind UTC's.
        var from = DateOnly.FromDateTime(now.UtcDateTime).AddDays(-1);
        var weeks = await db.CoachingWeeks
            .Where(w => clubIds.Contains(w.Session.ClubId) && w.Session.RemovedAt == null && w.Date >= from)
            .Select(w => new
            {
                w.SessionId,
                w.Date,
                Cancelled = w.CancelledAt != null,
                PlayersIn = w.Replies.Count(r => r.Answer == SocialAnswer.In),
                YourReplies = w.Replies
                    .Where(r => r.Membership.Player.UserId == userId)
                    .Select(r => new YourCoachingReply(r.PlayerId, r.Answer))
                    .ToList(),
            })
            .ToDictionaryAsync(w => (w.SessionId, w.Date), cancellationToken);

        MemberCoachingWeek Week(CoachingSession session, DateOnly date, string timeZone)
        {
            var saved = weeks.GetValueOrDefault((session.Id, date));
            return new MemberCoachingWeek(
                date,
                saved?.Cancelled == true,
                CoachingWeeks.HasStarted(session, date, timeZone, now),
                saved?.PlayersIn ?? 0,
                saved?.YourReplies ?? []);
        }

        var read = clubs
            .Select(club => new MemberClubCoaching(
                club.Id,
                club.Name,
                [
                    .. sessions[club.Id].Select(s => new MemberCoachingSession(
                        s.Id, s.Name, s.Audience, s.Weekday, s.StartTime, s.EndTime, s.Places, s.Note,
                        [.. CoachingWeeks.Upcoming(s, club.TimeZone, now).Select(date => Week(s, date, club.TimeZone))])),
                ],
                [.. coaches[club.Id].Select(CoachingTimetable.Summary)]))
            .ToList();
        return TypedResults.Ok(new GetMemberCoachingResponse(read, new PageInfo(read.Count)));
    }
}
