using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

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

        return new NotificationMessage(
            NotificationSubject.Game(queried.GameId),
            "Your game's score has been queried",
            "A game score was queried",
            [
                $"{game.ChangedBy} has a different score.",
                game.Match,
                game.Result(proposed),
                .. confirmation.Note is { } note ? [$"They said: {note}"] : Array.Empty<string>(),
                "If theirs is right, accept it. If not, a league manager will sort it out.",
                game.Where,
            ],
            GameNews.LinkTo(queried.GameId),
            []);
    }
}
