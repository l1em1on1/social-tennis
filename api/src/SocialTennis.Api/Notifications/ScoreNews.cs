using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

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

    public NotificationMessage Message(string title, string summary, bool changed, string whatNext) =>
        new(
            NotificationSubject.Game(Score.GameId),
            title,
            summary,
            [
                $"{(ById is null ? "A manager" : Game.ChangedBy)} {(changed ? "changed" : "entered")} the score.",
                Game.Match,
                Game.Result(ScoreValue.Of(Score)),
                $"Played {GameNews.When(Score.PlayedOn, null)}",
                whatNext,
                Game.Where,
            ],
            GameNews.LinkTo(Score.GameId),
            []);
}
