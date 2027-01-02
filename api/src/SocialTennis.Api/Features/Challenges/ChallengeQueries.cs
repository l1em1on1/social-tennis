using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Challenges.Contracts;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.Challenges;

internal static class ChallengeQueries
{
    /// <summary>
    /// Waiting for answers, or on. <see cref="Challenge.StateOn"/> is the same rule for one already read: change one with
    /// the other.
    /// </summary>
    public static IQueryable<Challenge> Live(TennisDbContext db, DateTimeOffset now)
    {
        var utcNow = now.UtcDateTime;
        return db.Challenges.Where(c => c.Ending == null
            && (c.Players.All(p => p.AcceptedAt != null)
                || c.Date >= DateOnly.FromDateTime(TennisDbContext.ClockIn(c.Club.TimeZone, utcNow))));
    }

    /// <summary>Dated today or later: one that was on and whose date has passed was played.</summary>
    public static IQueryable<Challenge> StillToPlay(TennisDbContext db, DateTimeOffset now)
    {
        var utcNow = now.UtcDateTime;
        return db.Challenges.Where(c => c.Ending == null
            && c.Date >= DateOnly.FromDateTime(TennisDbContext.ClockIn(c.Club.TimeZone, utcNow)));
    }

    /// <summary>
    /// Those with a Player of the User's in them, while that Player is in the Club. A Manager or an Admin sees no others
    /// (ADR-0003).
    /// </summary>
    public static IQueryable<Challenge> SeenBy(TennisDbContext db, Guid userId)
    {
        var members = ClubMembers.Active(db).Where(m => m.Player.UserId == userId);
        return db.Challenges.Where(c => c.Players.Any(p => members.Any(m => m.PlayerId == p.PlayerId && m.ClubId == c.ClubId)));
    }

    public static async Task<List<ChallengeView>> ReadAsync(
        IQueryable<Challenge> challenges, Guid userId, TimeProvider clock, CancellationToken cancellationToken)
    {
        var read = await challenges
            .AsNoTracking()
            .AsSplitQuery()
            .Include(c => c.Club)
            .Include(c => c.Players).ThenInclude(p => p.Player)
            .OrderBy(c => c.Date)
            .ThenBy(c => c.StartTime)
            .ThenBy(c => c.Id)
            .ToListAsync(cancellationToken);
        return [.. read.Select(c => ChallengeView.Of(c, ClubCalendar.Today(c.Club.TimeZone, clock), userId))];
    }
}
