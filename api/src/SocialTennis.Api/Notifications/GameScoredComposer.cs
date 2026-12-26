using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;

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
        return news.Message(
            scored.Changed ? "Your game's score was changed" : "Your game's score is in",
            scored.Changed ? "A game score was changed" : "A game score is in",
            scored.Changed,
            stageOpen
                ? "Not right? Anyone who played can change it until the stage closes."
                : "Not right? Ask a league manager to change it.");
    }
}
