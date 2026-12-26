using System.Text;
using SocialTennis.Api.Data;

namespace SocialTennis.Api.Notifications;

/// <summary>
/// Nothing once the Date has moved or been cleared: that change took back what was told before it, and this would tell
/// it again.
/// </summary>
public sealed class GameDateAgreedComposer(TennisDbContext db, TimeProvider clock) : NotificationComposer<GameDateAgreed>
{
    public override async Task<NotificationMessage?> ComposeAsync(GameDateAgreed agreed, CancellationToken cancellationToken)
    {
        var game = await GameNews.OfAsync(db, agreed.GameId, agreed.SetById, cancellationToken);
        if (game is null || game.Date != agreed.Date || game.StartTime != agreed.StartTime)
        {
            return null;
        }

        var calendar = GameCalendarFile.Write(
            new GameCalendarEvent(
                agreed.GameId,
                agreed.Date,
                agreed.StartTime,
                game.TimeZone,
                game.ScoreFormat.SetsPerGame,
                GameCalendarFile.Summary(game.Sides),
                GameCalendarFile.Description(game.LeagueName, game.ClubName, game.Division, game.StageNumber),
                agreed.Court),
            clock.GetUtcNow());

        var when = GameNews.When(agreed.Date, agreed.StartTime);
        return new NotificationMessage(
            NotificationSubject.Game(agreed.GameId),
            $"Your game's on: {when}",
            "A game date has been agreed",
            [
                $"{game.ChangedBy} set the date for your game.",
                game.Match,
                string.IsNullOrEmpty(agreed.Court) ? when : $"{when} · {agreed.Court}",
                game.Where,
            ],
            GameNews.LinkTo(agreed.GameId),
            [new NotificationAttachment(GameCalendarFile.FileName(agreed.Date), GameCalendarFile.ContentType, Encoding.UTF8.GetBytes(calendar))]);
    }
}
