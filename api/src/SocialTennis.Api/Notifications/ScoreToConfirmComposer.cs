using SocialTennis.Api.Data;

namespace SocialTennis.Api.Notifications;

public sealed class ScoreToConfirmComposer(TennisDbContext db) : NotificationComposer<ScoreToConfirm>
{
    public override async Task<NotificationMessage?> ComposeAsync(ScoreToConfirm asked, CancellationToken cancellationToken) =>
        await ScoreNews.OfAsync(db, asked.GameId, asked.Version, asked.ById, cancellationToken) is { } news
            ? news.Message(
                "Can you confirm your game's score?",
                "A game score needs confirming",
                asked.Changed,
                $"Is it right? Confirm it, or say what you have, by {news.Game.DayOf(asked.AnswerBy)}. After that it stands.")
            : null;
}
