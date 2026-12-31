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
        { Refusal: RefusalCode.ScoreToAnswer } => Refusals.Conflict(
            RefusalCode.ScoreToAnswer,
            title: "The other side entered this score, and it's waiting for your answer.",
            detail: "Confirm it, or give the score you have."),
        _ => throw new ArgumentException($"Not a refusal to change a Score: {answer}.", nameof(answer)),
    };

    public static ProblemHttpResult ScoreChanged() =>
        Refusals.Conflict(
            RefusalCode.ScoreChanged,
            title: "The score changed after you opened it.",
            detail: "Open it again to see it as it is now, and make your change again.");

    /// <summary>Errors are by wire name.</summary>
    public static (int Winner, Dictionary<string, FieldProblem> Errors) Check(
        ScoreFormat format, int stageNumber, DateOnly stageStart, DateOnly today, IScoreEntry entry)
    {
        var errors = new Dictionary<string, FieldProblem>();
        var check = ScoreRules.Check(format, entry.Sets, entry.RetirementWinner);
        if (!check.IsValid)
        {
            errors[check.Field!] = check.Problem!;
        }

        if (entry.PlayedOn < stageStart)
        {
            errors["playedOn"] = new FieldProblem(
                FieldErrorCode.PlayedBeforeStage,
                $"Stage {stageNumber} started on {MessageDate.Of(stageStart)}: the game can't have been played before that.",
                Stage: stageNumber,
                StageStart: stageStart);
        }
        else if (entry.PlayedOn > today)
        {
            errors["playedOn"] = new FieldProblem(FieldErrorCode.PlayedInFuture, "The date played can't be in the future.");
        }

        return (check.Winner, errors);
    }

    public static ScoreValue ValueOf(IScoreEntry entry, int winner) =>
        new() { PlayedOn = entry.PlayedOn, Sets = [.. entry.Sets], Winner = winner, Retired = entry.RetirementWinner is not null };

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
        if (byPlayerId is { } enteredBy)
        {
            await ScoreConfirmations.AskAsync(db, game, 3 - lineup.SideOf(enteredBy)!.Value, at, cancellationToken);
        }

        await game.CommitAsync(cancellationToken);
        return score.Version;
    }

    /// <summary>
    /// Refused when the Score has changed since the version given (ADR-0018). One the same as the Score already is
    /// changes and records nothing.
    /// </summary>
    public static async Task<ScoreChanging> ChangeAsync(
        TennisDbContext db,
        Score score,
        ScoreValue after,
        uint version,
        ScoreChangeKind kind,
        DateTimeOffset at,
        Guid byUserId,
        Guid? byPlayerId,
        CancellationToken cancellationToken)
    {
        var before = ScoreValue.Of(score);
        if (before.IsSameAs(after))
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
        await ScoreConfirmations.TakeBackNewsAsync(db, score.GameId, cancellationToken);
        return new ScoreChanging(score.Version);
    }

    /// <summary>
    /// Not the Player who entered or changed it, nor any other that User holds. The side asked to confirm it hears so.
    /// </summary>
    public static async Task TellAsync(
        TennisDbContext db,
        Notifier notifier,
        LockedGame game,
        GameLineup lineup,
        uint version,
        Guid byUserId,
        Guid? byPlayerId,
        bool changed,
        CancellationToken cancellationToken)
    {
        var asked = await db.ScoreConfirmations
            .Where(c => c.GameId == game.Id && c.AnsweredAt == null)
            .Select(c => new { c.AskedSide, c.AnswerBy })
            .SingleOrDefaultAsync(cancellationToken);
        var askedPlayers = asked is null ? [] : lineup.OnSide(asked.AskedSide).ToList();
        NotificationAudience HoldersOf(IEnumerable<Guid> players) => NotificationAudience.HoldersOf(players, game.ClubId, byUserId);
        notifier.Raise(
            new GameScored(game.Id, version, byPlayerId, changed),
            HoldersOf(lineup.Plays.Select(e => e.PlayerId).Where(id => id != byPlayerId && !askedPlayers.Contains(id))));
        // Last: the bell keeps one item for a Game, and for someone with a Player on each side it's the asking.
        if (asked is not null)
        {
            notifier.Raise(new ScoreToConfirm(game.Id, version, byPlayerId, changed, asked.AnswerBy), HoldersOf(askedPlayers));
        }
    }
}

/// <summary>Version is null when nothing changed.</summary>
public readonly record struct ScoreChanging(uint? Version, ProblemHttpResult? Refused = null);
