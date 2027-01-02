using System.Linq.Expressions;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Challenges.Contracts;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.Challenges;

internal static class ChallengeQueries
{
    /// <summary>
    /// Waiting for answers, or on with no approved score. <see cref="Challenge.StateOn"/> is the same rule for one already read: change one with
    /// the other.
    /// </summary>
    public static IQueryable<Challenge> Live(TennisDbContext db, DateTimeOffset now)
    {
        var utcNow = now.UtcDateTime;
        var approved = db.Challenges.Where(Approved(now));
        return db.Challenges.Where(c => c.Ending == null
            && !approved.Any(a => a.Id == c.Id)
            && (c.Players.All(p => p.AcceptedAt != null)
                || c.Date >= DateOnly.FromDateTime(TennisDbContext.ClockIn(c.Club.TimeZone, utcNow))));
    }

    /// <summary>The only ones to count. <see cref="ChallengeScore.StatusAt"/> is the same rule for one already read.</summary>
    public static Expression<Func<Challenge, bool>> Approved(DateTimeOffset now) =>
        c => c.Score != null && (c.Score.ConfirmedAt != null || c.Score.AnswerBy <= now);

    /// <summary>Approved, and not Private: the only ones the Club sees, its Managers included.</summary>
    public static IQueryable<Challenge> SeenByClub(TennisDbContext db, Guid clubId, DateTimeOffset now) =>
        db.Challenges.Where(c => c.ClubId == clubId && c.Kind != ChallengeKind.Private).Where(Approved(now));

    /// <summary>Dated today or later, with no score: one that was on and whose date has passed was played.</summary>
    public static IQueryable<Challenge> StillToPlay(TennisDbContext db, DateTimeOffset now)
    {
        var utcNow = now.UtcDateTime;
        return db.Challenges.Where(c => c.Ending == null
            && c.Score == null
            && c.Date >= DateOnly.FromDateTime(TennisDbContext.ClockIn(c.Club.TimeZone, utcNow)));
    }

    /// <summary>
    /// Those with a Player of the User's in them, while that Player is in the Club. Being a Manager or an Admin adds
    /// none here (ADR-0003): what a Club's Managers see is <see cref="SeenByClub"/>.
    /// </summary>
    public static IQueryable<Challenge> SeenBy(TennisDbContext db, Guid userId)
    {
        var members = ClubMembers.Active(db).Where(m => m.Player.UserId == userId);
        return db.Challenges.Where(c => c.Players.Any(p => members.Any(m => m.PlayerId == p.PlayerId && m.ClubId == c.ClubId)));
    }

    /// <summary>In every Club the Player is in now.</summary>
    public static IQueryable<Challenge> Of(TennisDbContext db, Guid playerId)
    {
        var memberships = ClubMembers.Active(db).Where(m => m.PlayerId == playerId);
        return db.Challenges.Where(c => c.Players.Any(p => p.PlayerId == playerId) && memberships.Any(m => m.ClubId == c.ClubId));
    }

    /// <summary>In the order given.</summary>
    public static async Task<List<ChallengeView>> ReadAsync(
        IQueryable<Challenge> challenges, Guid userId, TimeProvider clock, CancellationToken cancellationToken)
    {
        var read = await challenges
            .AsNoTracking()
            .Include(c => c.Club)
            .Include(c => c.Players).ThenInclude(p => p.Player)
            .Include(c => c.Score)
            .ToListAsync(cancellationToken);
        var now = clock.GetUtcNow();
        return [.. read.Select(c => ChallengeView.Of(c, ClubCalendar.DateOf(now, c.Club.TimeZone), now, userId))];
    }
}
