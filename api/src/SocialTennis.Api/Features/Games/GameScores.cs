using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Games.Contracts;
using SocialTennis.Api.Notifications;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.Games;

/// <summary>
/// What the writes to a Game's Score share, once the Game is read (<see cref="LockedGame"/>): the refusals with
/// their stable <c>type</c> (ADR-0017), the checks on what was entered, and a Score's creation and changes with their
/// history entries.
/// </summary>
public static class GameScores
{
    /// <summary>
    /// The problem for what <see cref="GameRules"/> refused, worded for a Score: 403 <c>not-in-game</c> to a Player
    /// not in the Game, or the 409 with its type.
    /// </summary>
    public static ProblemHttpResult Refused(GameAnswer answer) => answer switch
    {
        { Verdict: GameVerdict.NotYours } => Refusals.Forbidden(
            RefusalCode.NotInGame, "Only a Player in this game can enter its score."),
        { Refusal: RefusalCode.NotPlayed } => Refusals.Conflict(
            RefusalCode.NotPlayed, "A manager has marked this game as not played, so it takes no score."),
        { Refusal: RefusalCode.AlreadyScored } => Refusals.Conflict(
            RefusalCode.AlreadyScored, "This game already has a score."),
        { Refusal: RefusalCode.NotScored } => Refusals.Conflict(
            RefusalCode.NotScored, "This game has no score to change yet."),
        { Refusal: RefusalCode.StageClosed } => Refusals.Conflict(
            RefusalCode.StageClosed, "This game's Stage has closed, so only a Manager can change its score."),
        _ => throw new ArgumentException($"Not a refusal to change a Score: {answer}.", nameof(answer)),
    };

    public static ProblemHttpResult ScoreChanged() =>
        Refusals.Conflict(
            RefusalCode.ScoreChanged,
            title: "The score changed after you opened it.",
            detail: "Open it again to see it as it is now, and make your change again.");

    /// <summary>
    /// The entry's Sets against the League's format (<see cref="ScoreRules"/>), and its Date
    /// played from the Stage's first day to today where the Club is. The winning Side, and the
    /// problems by wire name: none when it can be saved.
    /// </summary>
    public static (int Winner, Dictionary<string, string[]> Errors) Check(
        ScoreFormat format, int stageNumber, DateOnly stageStart, DateOnly today, IScoreEntry entry)
    {
        var errors = new Dictionary<string, string[]>();
        var check = ScoreRules.Check(format, entry.Sets, entry.RetirementWinner);
        if (!check.IsValid)
        {
            errors[check.Field!] = [check.Message!];
        }

        if (entry.PlayedOn < stageStart)
        {
            errors["playedOn"] = [$"Stage {stageNumber} started on {MessageDate.Of(stageStart)}: the game can't have been played before that."];
        }
        else if (entry.PlayedOn > today)
        {
            errors["playedOn"] = ["The date played can't be in the future."];
        }

        return (check.Winner, errors);
    }

    /// <summary>
    /// Gives the Game its Score: the entry, made by <paramref name="byUserId"/> acting as
    /// <paramref name="byPlayerId"/> (none when a Manager records it), recorded as <paramref name="kind"/> to start its
    /// history, with who played it as <paramref name="lineup"/> has it now. Saved and committed. Nobody else gives
    /// it one meanwhile: <paramref name="game"/> holds the League's results lock, and was read without a Score under it. Returns
    /// the Score's version.
    /// </summary>
    public static async Task<uint> CreateAsync(
        TennisDbContext db,
        LockedGame game,
        GameLineup lineup,
        IScoreEntry entry,
        int winner,
        ScoreChangeKind kind,
        DateTimeOffset at,
        Guid byUserId,
        Guid? byPlayerId,
        CancellationToken cancellationToken)
    {
        var score = new Score
        {
            GameId = game.Id,
            LeagueId = game.LeagueId,
            PlayedOn = entry.PlayedOn,
            Sets = [.. entry.Sets],
            Winner = winner,
            Retired = entry.RetirementWinner is not null,
            SubmittedById = byPlayerId,
            SubmittedByUserId = byUserId,
            SubmittedAt = at,
        };
        db.Scores.Add(score);
        db.ScoreChanges.Add(new ScoreChange
        {
            Id = Guid.NewGuid(),
            LeagueId = game.LeagueId,
            GameId = game.Id,
            Kind = kind,
            At = at,
            ByUserId = byUserId,
            ByPlayerId = byPlayerId,
            After = ScoreValue.Of(score),
        });
        GameLineups.Record(db, game.LeagueId, game.Id, lineup);
        await db.SaveChangesAsync(cancellationToken);
        await game.CommitAsync(cancellationToken);
        return score.Version;
    }

    /// <summary>
    /// Changes <paramref name="score"/> to the entry, made from <paramref name="version"/>, and
    /// records it as <paramref name="kind"/> by <paramref name="byUserId"/> (acting as
    /// <paramref name="byPlayerId"/>, unless a Manager's override), with the value before. An entry
    /// that says what the Score already does changes and records nothing. Refused when the Score
    /// has changed since that version. Changing it takes back what its Players were told of the one before.
    /// </summary>
    public static async Task<ScoreChanging> ChangeAsync(
        TennisDbContext db,
        Score score,
        IScoreEntry entry,
        uint version,
        int winner,
        ScoreChangeKind kind,
        DateTimeOffset at,
        Guid byUserId,
        Guid? byPlayerId,
        CancellationToken cancellationToken)
    {
        var before = ScoreValue.Of(score);
        var after = new ScoreValue
        {
            PlayedOn = entry.PlayedOn,
            Sets = [.. entry.Sets],
            Winner = winner,
            Retired = entry.RetirementWinner is not null,
        };
        if (before.PlayedOn == after.PlayedOn && before.Winner == after.Winner && before.Retired == after.Retired
            && before.Sets.SequenceEqual(after.Sets))
        {
            return new ScoreChanging(null);
        }

        // The UPDATE is conditioned on the version the client saw, not the one just loaded (ADR-0018).
        db.Entry(score).Property(s => s.Version).OriginalValue = version;
        score.PlayedOn = after.PlayedOn;
        score.Sets = [.. after.Sets];
        score.Winner = after.Winner;
        score.Retired = after.Retired;
        db.ScoreChanges.Add(new ScoreChange
        {
            Id = Guid.NewGuid(),
            LeagueId = score.LeagueId,
            GameId = score.GameId,
            Kind = kind,
            At = at,
            ByUserId = byUserId,
            ByPlayerId = byPlayerId,
            Before = before,
            After = after,
        });
        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateConcurrencyException)
        {
            return new ScoreChanging(null, ScoreChanged());
        }

        // The one who changed it hears nothing new, so what they were told of the old Score wouldn't be replaced.
        await db.UserNotifications.Where(n => n.GameId == score.GameId && n.PlayerId == null).ExecuteDeleteAsync(cancellationToken);
        return new ScoreChanging(score.Version);
    }

    /// <summary>
    /// Tells the Game's other Players of its Score, once it's saved: who played it, but not the Player who entered or
    /// changed it (none for a Manager), nor any other that User holds.
    /// </summary>
    public static void Tell(Notifier notifier, LockedGame game, GameLineup lineup, uint version, Guid byUserId, Guid? byPlayerId, bool changed) =>
        notifier.Raise(
            new GameScored(game.Id, version, byPlayerId, changed),
            NotificationAudience.HoldersOf(lineup.Plays.Select(e => e.PlayerId).Where(id => id != byPlayerId), game.ClubId, byUserId));
}

/// <summary>What became of a change to a Score: its version once changed, none if it said the same already or was refused.</summary>
public readonly record struct ScoreChanging(uint? Version, ProblemHttpResult? Refused = null);
