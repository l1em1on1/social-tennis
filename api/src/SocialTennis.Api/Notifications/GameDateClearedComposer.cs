using SocialTennis.Api.Data;

namespace SocialTennis.Api.Notifications;

/// <summary>
/// What a <see cref="GameDateCleared"/> says, on any channel: which day the Game isn't on any more, who cleared it, the
/// match, the League and Club, and a link to the Game. Not that it needs a new Date: a Score can go in without one, and
/// this is still kept.
/// </summary>
/// <remarks>Nothing when the Game has gone meanwhile, or has a Date again: that has news of its own.</remarks>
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
