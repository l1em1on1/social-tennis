using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Games.Contracts;
using SocialTennis.Api.Notifications;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.Games;

public static class GameScores
{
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

    /// <summary>Errors are by wire name.</summary>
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
    /// Saves and commits. The Game must be read under the League's results lock, with no Score, so nobody else gives it
    /// one meanwhile.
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
    /// Refused when the Score has changed since the version given (ADR-0018). An entry that says what the Score already
    /// does changes and records nothing.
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

    /// <summary>Not the Player who entered or changed it, nor any other that User holds.</summary>
    public static void Tell(Notifier notifier, LockedGame game, GameLineup lineup, uint version, Guid byUserId, Guid? byPlayerId, bool changed) =>
        notifier.Raise(
            new GameScored(game.Id, version, byPlayerId, changed),
            NotificationAudience.HoldersOf(lineup.Plays.Select(e => e.PlayerId).Where(id => id != byPlayerId), game.ClubId, byUserId));
}

/// <summary>Version is null when nothing changed.</summary>
public readonly record struct ScoreChanging(uint? Version, ProblemHttpResult? Refused = null);
