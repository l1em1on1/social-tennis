using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

/// <summary>
/// What a <see cref="GameScored"/> says, on any channel: who entered or changed the Score, the match, who won, by what
/// and when, what to do if it's wrong, the League and Club, and a link to the Game. Nothing once the Score has changed
/// again: that has news of its own, by whoever did it.
/// </summary>
public sealed class GameScoredComposer(TennisDbContext db) : NotificationComposer<GameScored>
{
    public override async Task<NotificationMessage?> ComposeAsync(GameScored scored, CancellationToken cancellationToken)
    {
        var score = await db.Scores
            .AsNoTracking()
            .Where(s => s.GameId == scored.GameId && s.Version == scored.Version)
            .SingleOrDefaultAsync(cancellationToken);
        if (score is null || await GameNews.OfAsync(db, scored.GameId, scored.ById, cancellationToken) is not { } game)
        {
            return null;
        }

        var stageOpen = await db.Games.AnyAsync(g => g.Id == scored.GameId && g.Stage.ClosedAt == null, cancellationToken);
        var by = scored.ById is null ? "A manager" : game.ChangedBy;
        return new NotificationMessage(
            NotificationSubject.Game(scored.GameId),
            scored.Changed ? "Your game's score was changed" : "Your game's score is in",
            scored.Changed ? "A game score was changed" : "A game score is in",
            [
                scored.Changed ? $"{by} changed the score." : $"{by} entered the score.",
                game.Match,
                Result(score, game),
                $"Played {GameNews.When(score.PlayedOn, null)}",
                stageOpen ? "Not right? Anyone who played can change it until the stage closes." : "Not right? Ask a league manager to change it.",
                game.Where,
            ],
            GameNews.LinkTo(scored.GameId),
            []);
    }

    /// <summary>"Ann &amp; Bob won 6–4 3–6 [10–7]", the winners' games first, each Set as the app shows it (<c>formatSet</c>, web/src/lib/score.ts).</summary>
    private static string Result(Score score, GameNews game)
    {
        var sets = score.Sets.Select((set, index) =>
        {
            var games = score.Winner == 1 ? $"{set.First}–{set.Second}" : $"{set.Second}–{set.First}";
            return game.ScoreFormat.IsMatchTiebreak(index) ? $"[{games}]"
                : set is { FirstTiebreak: { } first, SecondTiebreak: { } second } ? $"{games}({Math.Min(first, second)})"
                : games;
        });
        return $"{string.Join(" & ", game.Sides[score.Winner - 1])} won {string.Join(" ", sets)}{(score.Retired ? " (retired)" : "")}";
    }
}
