using System.Globalization;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Npgsql;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Games.Contracts;

namespace SocialTennis.Api.Features.Games;

/// <summary>
/// What the writes to a Game's result or arrangement share (#38, #10, #289): the one read under the League's results
/// lock that <see cref="GameRules"/> is asked about, the refusals with their stable <c>type</c> (ADR-0017), the checks
/// on what was entered, and a Score's creation and changes with their history entries.
/// </summary>
public static class GameScores
{
    /// <summary>The advisory-lock class of a League's results (1160001–1160004 are taken: docs/architecture.md).</summary>
    private const int ResultsLockClass = 1_160_005;

    /// <summary>
    /// Begins a transaction holding the League's results lock (#10): every
    /// write to a Game's Score or played state takes it, and so will closing
    /// the Stage, so a close sees every result it counts and none lands after.
    /// Read the Game's state after taking it. The lock goes with the transaction.
    /// </summary>
    public static async Task<IDbContextTransaction> LockResultsAsync(TennisDbContext db, Guid leagueId, CancellationToken cancellationToken)
    {
        var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        await TakeResultsLockAsync(db, leagueId, cancellationToken);
        return transaction;
    }

    /// <summary>Takes the League's results lock in the transaction already open, as closing a Stage does beside the League's entry lock.</summary>
    public static async Task TakeResultsLockAsync(TennisDbContext db, Guid leagueId, CancellationToken cancellationToken) =>
        await db.Database.ExecuteSqlAsync(
            $"SELECT pg_advisory_xact_lock({ResultsLockClass}, hashtext({leagueId.ToString()}))", cancellationToken);

    /// <summary>The League of a Game, to lock its results before reading it; none for no such Game.</summary>
    public static Task<Guid?> LeagueOfAsync(TennisDbContext db, Guid gameId, CancellationToken cancellationToken) =>
        db.Games.Where(g => g.Id == gameId).Select(g => (Guid?)g.LeagueId).SingleOrDefaultAsync(cancellationToken);

    /// <summary>
    /// Finds the Game's League, takes its results lock (<see cref="LockResultsAsync"/>) and reads the Game under it,
    /// once (#289): what <see cref="GameRules"/> is asked about, and what the writes need. None for no such Game, with
    /// the transaction already ended.
    /// </summary>
    public static async Task<LockedGame?> LockAsync(TennisDbContext db, Guid gameId, CancellationToken cancellationToken)
    {
        if (await LeagueOfAsync(db, gameId, cancellationToken) is not { } leagueId)
        {
            return null;
        }

        var transaction = await LockResultsAsync(db, leagueId, cancellationToken);
        try
        {
            var game = await db.Games
                .Where(g => g.Id == gameId)
                .Select(g => new
                {
                    g.LeagueId,
                    g.Stage.Number,
                    g.Stage.StartDate,
                    LeagueEndDate = g.Stage.League.EndDate,
                    g.Stage.League.Club.TimeZone,
                    g.Stage.League.ScoreFormat,
                    g.Date,
                    g.StartTime,
                    Scored = g.Score != null,
                    NotPlayed = g.VoidedAt != null,
                    StageClosed = g.Stage.ClosedAt != null,
                    SideWithdrawn = g.Sides.Any(s => s.Team.WithdrawnAt != null),
                })
                .SingleOrDefaultAsync(cancellationToken);
            if (game is null)
            {
                await transaction.DisposeAsync();
                return null;
            }

            return new LockedGame(transaction)
            {
                Id = gameId,
                LeagueId = game.LeagueId,
                StageNumber = game.Number,
                StageStart = game.StartDate,
                LeagueEnd = game.LeagueEndDate,
                TimeZone = game.TimeZone,
                ScoreFormat = game.ScoreFormat,
                Date = game.Date,
                StartTime = game.StartTime,
                State = new GameState(game.Scored, game.NotPlayed, game.StageClosed, game.SideWithdrawn),
            };
        }
        catch
        {
            await transaction.DisposeAsync();
            throw;
        }
    }

    /// <summary>
    /// A Game read once under its League's results lock (<see cref="LockAsync"/>). It holds the transaction the lock
    /// goes with: commit it once written. Disposing it ends the transaction, and the lock with it.
    /// </summary>
    public sealed class LockedGame(IDbContextTransaction transaction) : IAsyncDisposable
    {
        public required Guid Id { get; init; }

        public required Guid LeagueId { get; init; }

        public required int StageNumber { get; init; }

        public required DateOnly StageStart { get; init; }

        public required DateOnly LeagueEnd { get; init; }

        /// <summary>The Club's, for what day it is there (ADR-0016).</summary>
        public required string TimeZone { get; init; }

        public required ScoreFormat ScoreFormat { get; init; }

        /// <summary>The Date its Players agreed (#9), none until one does.</summary>
        public required DateOnly? Date { get; init; }

        /// <summary>When it starts on that Date (#276).</summary>
        public required TimeOnly? StartTime { get; init; }

        /// <summary>What <see cref="GameRules"/> is asked about.</summary>
        public required GameState State { get; init; }

        public Task CommitAsync(CancellationToken cancellationToken) => transaction.CommitAsync(cancellationToken);

        public ValueTask DisposeAsync() => transaction.DisposeAsync();
    }

    /// <summary>
    /// The problem for what <see cref="GameRules"/> refused, worded for a Score: 403 <c>not-in-game</c> to a Player
    /// not in the Game, or the 409 with its type.
    /// </summary>
    public static ProblemHttpResult Refused(GameAnswer answer) => answer switch
    {
        { Verdict: GameVerdict.NotYours } => Problem(
            StatusCodes.Status403Forbidden, "not-in-game", "Only a Player in this game can enter its score."),
        { Refusal: GameRefusal.NotPlayed } => Problem(
            StatusCodes.Status409Conflict, GameRefusal.NotPlayed, "A manager has marked this game as not played, so it takes no score."),
        { Refusal: GameRefusal.AlreadyScored } => AlreadyScored(),
        { Refusal: GameRefusal.NotScored } => Problem(
            StatusCodes.Status409Conflict, GameRefusal.NotScored, "This game has no score to change yet."),
        { Refusal: GameRefusal.StageClosed } => Problem(
            StatusCodes.Status409Conflict, GameRefusal.StageClosed, "This game's Stage has closed, so only a Manager can change its score."),
        _ => throw new ArgumentException($"Not a refusal to change a Score: {answer}.", nameof(answer)),
    };

    public static ProblemHttpResult AlreadyScored() =>
        Problem(StatusCodes.Status409Conflict, GameRefusal.AlreadyScored, "This game already has a score.");

    /// <summary>The stable <c>type</c> of <see cref="ScoreChanged"/> (ADR-0017, ADR-0018).</summary>
    public const string ScoreChangedType = "score-changed";

    public static ProblemHttpResult ScoreChanged() =>
        TypedResults.Problem(
            statusCode: StatusCodes.Status409Conflict,
            type: ScoreChangedType,
            title: "The score changed after you opened it.",
            detail: "Open it again to see it as it is now, and make your change again.");

    private static ProblemHttpResult Problem(int status, string type, string title) =>
        TypedResults.Problem(statusCode: status, type: type, title: title);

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
            // Month names in English whatever the server's culture: the app's language.
            errors["playedOn"] =
            [
                string.Create(
                    CultureInfo.InvariantCulture,
                    $"Stage {stageNumber} started on {stageStart:d MMM yyyy}: the game can't have been played before that."),
            ];
        }
        else if (entry.PlayedOn > today)
        {
            errors["playedOn"] = ["The date played can't be in the future."];
        }

        return (check.Winner, errors);
    }

    /// <summary>
    /// Gives the Game its Score (#38, #10): the entry, made by <paramref name="byUserId"/> acting as
    /// <paramref name="byPlayerId"/> (none when a Manager records it), recorded as <paramref name="kind"/> to start its
    /// history, with who played it as <paramref name="lineup"/> has it now (#11). Saved and committed: null once it
    /// is; the refusal when someone gave it one first.
    /// </summary>
    public static async Task<ProblemHttpResult?> CreateAsync(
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
        try
        {
            await db.SaveChangesAsync(cancellationToken);
            await game.CommitAsync(cancellationToken);
        }
        catch (DbUpdateException exception) when (exception.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            // Someone else gave it one between the read and this save: the Score is keyed by its Game.
            return AlreadyScored();
        }

        return null;
    }

    /// <summary>
    /// Changes <paramref name="score"/> to the entry, made from <paramref name="version"/>, and
    /// records it as <paramref name="kind"/> by <paramref name="byUserId"/> (acting as
    /// <paramref name="byPlayerId"/>, unless a Manager's override), with the value before. An entry
    /// that says what the Score already does changes and records nothing. Null once saved; the
    /// refusal when the Score has changed since that version.
    /// </summary>
    public static async Task<ProblemHttpResult?> ChangeAsync(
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
            return null;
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
            return ScoreChanged();
        }

        return null;
    }
}
