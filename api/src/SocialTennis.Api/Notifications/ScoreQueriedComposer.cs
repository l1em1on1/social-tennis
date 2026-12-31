using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Words;

namespace SocialTennis.Api.Notifications;

public sealed class ScoreQueriedComposer(TennisDbContext db) : NotificationComposer<ScoreQueried>
{
    public override async Task<NotificationMessage?> ComposeAsync(ScoreQueried queried, CancellationToken cancellationToken)
    {
        var confirmation = await db.ScoreConfirmations
            .AsNoTracking()
            .SingleOrDefaultAsync(c => c.GameId == queried.GameId && c.Version == queried.Version, cancellationToken);
        if (confirmation?.Proposed is not { } proposed
            || await GameNews.OfAsync(db, queried.GameId, queried.ById, cancellationToken) is not { } game)
        {
            return null;
        }

        return NotificationMessage.Of(
            GameWords.ScoreQueried(game.ChangedBy, game.Match, game.Result(proposed), game.Where),
            NotificationSubject.Game(queried.GameId),
            GameNews.PathTo(queried.GameId));
    }
}
