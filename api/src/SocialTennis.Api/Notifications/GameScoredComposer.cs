using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Words;

namespace SocialTennis.Api.Notifications;

public sealed class GameScoredComposer(TennisDbContext db) : NotificationComposer<GameScored>
{
    public override async Task<NotificationMessage?> ComposeAsync(GameScored scored, CancellationToken cancellationToken)
    {
        if (await ScoreNews.OfAsync(db, scored.GameId, scored.Version, scored.ById, cancellationToken) is not { } news)
        {
            return null;
        }

        var stageOpen = await db.Games.AnyAsync(g => g.Id == scored.GameId && g.Stage.ClosedAt == null, cancellationToken);
        var whatNext = stageOpen ? GameWords.AnyoneCanChangeIt : GameWords.AskAManager;
        var game = news.For(scored.Changed);
        return news.Message(scored.Changed ? GameWords.ScoreChanged(game, whatNext) : GameWords.ScoreIn(game, whatNext));
    }
}
