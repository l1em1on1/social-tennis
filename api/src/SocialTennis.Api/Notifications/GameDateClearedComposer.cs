using SocialTennis.Api.Data;

namespace SocialTennis.Api.Notifications;

/// <summary>Doesn't say the Game needs a new Date: a Score can go in without one, and this is still kept.</summary>
public sealed class GameDateClearedComposer(TennisDbContext db) : NotificationComposer<GameDateCleared>
{
    public override async Task<NotificationMessage?> ComposeAsync(GameDateCleared cleared, CancellationToken cancellationToken)
    {
        if (await GameNews.OfAsync(db, cleared.GameId, cleared.ClearedById, cancellationToken) is not { Date: null } game)
        {
            return null;
        }

        return new NotificationMessage(
            NotificationSubject.Game(cleared.GameId),
            $"Your game's not on {GameNews.When(cleared.Date, cleared.StartTime)} any more",
            "A game date has been cleared",
            [
                $"{game.ChangedBy} cleared the date for your game.",
                game.Match,
                game.Where,
            ],
            GameNews.LinkTo(cleared.GameId),
            []);
    }
}
