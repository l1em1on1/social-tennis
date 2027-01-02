using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Challenges;

/// <summary>A Challenge under its lock, for one of its Players to change. Disposed without a commit, nothing changes.</summary>
internal sealed class LockedChallenge(
    TennisDbContext db, IDbContextTransaction transaction, Challenge challenge, DateOnly today, Guid userId) : IAsyncDisposable
{
    public Challenge Challenge => challenge;

    /// <summary>The Club's.</summary>
    public DateOnly Today => today;

    public ChallengeState State => challenge.StateOn(today);

    /// <summary>
    /// The same rule as <see cref="ChallengeQueries.StillToPlay"/>: change one with the other. Once its date has passed, or it has a
    /// score, nobody answers, moves or cancels it, so it can't come back for someone who has left the Club since.
    /// </summary>
    public bool IsStillToPlay => challenge.Ending is null && challenge.Score is null && challenge.Date >= today;

    /// <summary>A parent answers for each of theirs at once.</summary>
    public IEnumerable<ChallengePlayer> Held => challenge.Players.Where(p => p.Player.UserId == userId);

    /// <summary>None for a Player the User doesn't hold, or who isn't in it.</summary>
    public static async Task<LockedChallenge?> ForPlayerAsync(
        TennisDbContext db, Guid challengeId, Guid playerId, Guid userId, TimeProvider clock, CancellationToken cancellationToken)
    {
        var transaction = await ChallengeLock.BeginAsync(db, challengeId, cancellationToken);
        var challenge = await ChallengeQueries.SeenBy(db, userId)
            .Include(c => c.Club)
            .Include(c => c.Players).ThenInclude(p => p.Player)
            .Include(c => c.Score)
            .SingleOrDefaultAsync(
                c => c.Id == challengeId && c.Players.Any(p => p.PlayerId == playerId && p.Player.UserId == userId), cancellationToken);
        if (challenge is null)
        {
            await transaction.DisposeAsync();
            return null;
        }

        return new LockedChallenge(db, transaction, challenge, ClubCalendar.Today(challenge.Club.TimeZone, clock), userId);
    }

    public void End(ChallengeEnding ending, Guid byPlayerId, DateTimeOffset now) =>
        (challenge.Ending, challenge.EndedById, challenge.EndedAt) = (ending, byPlayerId, now);

    /// <summary>
    /// What was told before is out of date for everyone, whoever made the change included: nothing new reaches them.
    /// </summary>
    public async Task CommitAndTakeBackNewsAsync(CancellationToken cancellationToken)
    {
        await db.SaveChangesAsync(cancellationToken);
        await db.UserNotifications.Where(n => n.ChallengeId == challenge.Id).ExecuteDeleteAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
    }

    /// <summary>For an answer with others still to come: only the User's own news is out of date.</summary>
    public async Task CommitAnswerAsync(CancellationToken cancellationToken)
    {
        await db.SaveChangesAsync(cancellationToken);
        await db.UserNotifications
            .Where(n => n.ChallengeId == challenge.Id && n.UserId == userId)
            .ExecuteDeleteAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
    }

    /// <summary>Why it's not <see cref="IsStillToPlay"/>.</summary>
    public ProblemHttpResult Settled() => challenge.Score is null ? Over() : Scored();

    public static ProblemHttpResult Scored() => Refusals.Conflict(RefusalCode.GameScored, "The Challenge has a score.");

    public static ProblemHttpResult Over() =>
        Refusals.Conflict(RefusalCode.ChallengeOver, "The Challenge was declined or cancelled, or its date has passed.");

    public ValueTask DisposeAsync() => transaction.DisposeAsync();
}
