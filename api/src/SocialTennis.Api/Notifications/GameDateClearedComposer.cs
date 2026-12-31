using SocialTennis.Api.Data;
using SocialTennis.Api.Words;

namespace SocialTennis.Api.Notifications;

public sealed class GameDateClearedComposer(TennisDbContext db) : NotificationComposer<GameDateCleared>
{
    public override async Task<NotificationMessage?> ComposeAsync(GameDateCleared cleared, CancellationToken cancellationToken)
    {
        if (await GameNews.OfAsync(db, cleared.GameId, cleared.ClearedById, cancellationToken) is not { Date: null } game)
        {
            return null;
        }

        return NotificationMessage.Of(
            GameWords.DateCleared(game.ChangedBy, game.Match, game.Where, cleared.Date, cleared.StartTime),
            NotificationSubject.Game(cleared.GameId),
            GameNews.PathTo(cleared.GameId));
    }
}
