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

/// <summary>
/// The caller's Clubs that have any coaching for them. A session for some Levels is left out unless one of their Players has
/// such a Level, or is still In or a Maybe from when they did.
/// </summary>
public static class GetMemberCoaching
{
    public static async Task<Ok<GetMemberCoachingResponse>> HandleAsync(
        ClaimsPrincipal user, TennisDbContext db, TimeProvider clock, CancellationToken cancellationToken)
    {
        var userId = user.UserId();
        var yours = (await ClubMembers.Active(db)
            .Where(m => m.Player.UserId == userId)
            .OrderBy(m => m.PlayerId)
            .Select(m => new { m.ClubId, m.PlayerId, m.Level })
            .ToListAsync(cancellationToken)).ToLookup(m => m.ClubId);
        var clubIds = yours.Select(club => club.Key).ToList();
        var clubs = await db.Clubs
            .Where(c => clubIds.Contains(c.Id))
            .OrderBy(c => c.Name)
            .ThenBy(c => c.Id)
            .Select(c => new { c.Id, c.Name, c.TimeZone })
            .ToListAsync(cancellationToken);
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

        var following = (await db.CoachingFollows
                .Where(f => f.Following && f.Membership.Player.UserId == userId)
                .OrderBy(f => f.PlayerId)
                .Select(f => new { f.SessionId, f.PlayerId })
                .ToListAsync(cancellationToken))
            .ToLookup(f => f.SessionId, f => f.PlayerId);

        static bool StillComing(MemberCoachingSession session) =>
            session.Weeks.Any(week => week.YourReplies.Any(reply => reply.Answer != SocialAnswer.Out));

        MemberCoachingWeek Week(CoachingSession session, DateOnly date, string timeZone)
        {
            var saved = weeks.GetValueOrDefault((session.Id, date));
            return new MemberCoachingWeek(
                date,
                saved?.Cancelled == true,
                CoachingWeeks.HasStarted(session, date, timeZone, now),
                session.TakesReplies ? saved?.PlayersIn ?? 0 : 0,
                session.TakesReplies ? saved?.YourReplies ?? [] : []);
        }

        var read = clubs
            .Select(club => new MemberClubCoaching(
                club.Id,
                club.Name,
                [
                    .. sessions[club.Id]
                        .Select(s => new MemberCoachingSession(
                            s.Id, s.Name, s.Audience, s.Weekday, s.StartTime, s.EndTime, s.Places, s.Note, s.MinLevel, s.MaxLevel, s.TakesReplies,
                            [.. yours[club.Id].Where(player => s.IsFor(player.Level)).Select(player => player.PlayerId)],
                            [.. following[s.Id]],
                            [.. CoachingWeeks.Upcoming(s, club.TimeZone, now).Select(date => Week(s, date, club.TimeZone))]))
                        .Where(s => s.YourPlayerIds.Count > 0 || StillComing(s)),
                ],
                [.. coaches[club.Id].Select(CoachingTimetable.Summary)]))
            .Where(club => club.Sessions.Count > 0 || club.Coaches.Count > 0)
            .ToList();
        return TypedResults.Ok(new GetMemberCoachingResponse(read, new PageInfo(read.Count)));
    }
}
