using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Words;

namespace SocialTennis.Api.Notifications;

internal sealed record ScoreNews(Score Score, GameNews Game, Guid? ById)
{
    /// <summary>Null once the Score has changed again.</summary>
    public static async Task<ScoreNews?> OfAsync(
        TennisDbContext db, Guid gameId, uint version, Guid? byId, CancellationToken cancellationToken)
    {
        var score = await db.Scores
            .AsNoTracking()
            .SingleOrDefaultAsync(s => s.GameId == gameId && s.Version == version, cancellationToken);
        return score is not null && await GameNews.OfAsync(db, gameId, byId, cancellationToken) is { } game
            ? new ScoreNews(score, game, byId)
            : null;
    }

    public ScoredGame For(bool changed) =>
        new(ById is null ? GameWords.SomeManager : Game.ChangedBy, changed, Game.Match, Game.Result(ScoreValue.Of(Score)), Score.PlayedOn, Game.Where);

    public NotificationMessage Message(MessageWords words) =>
        NotificationMessage.Of(words, NotificationSubject.Game(Score.GameId), GameNews.PathTo(Score.GameId));
}
