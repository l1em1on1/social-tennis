using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Words;

namespace SocialTennis.Api.Notifications;

public sealed class ScoreToConfirmComposer(TennisDbContext db, TimeProvider clock) : NotificationComposer<ScoreToConfirm>
{
    public override async Task<NotificationMessage?> ComposeAsync(ScoreToConfirm asked, CancellationToken cancellationToken) =>
        await StillWaitsAsync(asked.GameId, cancellationToken)
        && await ScoreNews.OfAsync(db, asked.GameId, asked.Version, asked.ById, cancellationToken) is { } news
            ? news.Message(GameWords.ScoreToConfirm(news.For(asked.Changed), news.Game.InItsTimeZone(asked.AnswerBy)))
            : null;

    /// <summary>An answer leaves the Score's version as it was.</summary>
    private async Task<bool> StillWaitsAsync(Guid gameId, CancellationToken cancellationToken)
    {
        var asking = await db.ScoreConfirmations
            .AsNoTracking()
            .Where(c => c.GameId == gameId)
            .Select(c => new { Confirmation = c, StageClosed = db.Games.Any(g => g.Id == gameId && g.Stage.ClosedAt != null) })
            .SingleOrDefaultAsync(cancellationToken);
        return asking?.Confirmation.StatusAt(clock.GetUtcNow(), asking.StageClosed) is ScoreConfirmationStatus.Waiting;
    }
}
