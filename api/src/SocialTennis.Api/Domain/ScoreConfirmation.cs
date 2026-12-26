namespace SocialTennis.Api.Domain;

/// <summary>
/// What the other side says of a Score a Player entered or changed, in a League that asks
/// (<see cref="League.ConfirmScores"/>).
/// </summary>
public class ScoreConfirmation
{
    public const int DaysToAnswer = 3;

    public const int NoteMaxLength = 200;

    public Guid GameId { get; set; }

    public Score Score { get; set; } = null!;

    public int AskedSide { get; set; }

    /// <summary>With no answer by then, the Score stands.</summary>
    public DateTimeOffset AnswerBy { get; set; }

    /// <summary>Null, once answered, for a Manager who settled it.</summary>
    public Guid? AnsweredById { get; set; }

    public Player? AnsweredBy { get; set; }

    public DateTimeOffset? AnsweredAt { get; set; }

    /// <summary>The Score the other side has instead. Null unless they queried it.</summary>
    public ScoreValue? Proposed { get; set; }

    public string? Note { get; set; }

    /// <summary>Postgres's xmin (ADR-0018): an answer sends the version it was based on.</summary>
    public uint Version { get; set; }

    public void Agree(Guid playerId, DateTimeOffset now) => Answer(playerId, null, null, now);

    public void Query(Guid playerId, ScoreValue proposed, string? note, DateTimeOffset now) =>
        Answer(playerId, proposed, string.IsNullOrWhiteSpace(note) ? null : note.Trim(), now);

    public void Settle(DateTimeOffset now) => Answer(null, null, null, now);

    private void Answer(Guid? playerId, ScoreValue? proposed, string? note, DateTimeOffset now)
    {
        AnsweredById = playerId;
        AnsweredAt = now;
        Proposed = proposed;
        Note = note;
    }

    /// <summary>Null once nobody answered in time, or the Stage closed first: the Score stands.</summary>
    public ScoreConfirmationStatus? StatusAt(DateTimeOffset now, bool stageClosed) =>
        StatusOf(AnsweredAt, Proposed is not null, AnswerBy, now, stageClosed);

    /// <summary>For a read that takes only these.</summary>
    public static ScoreConfirmationStatus? StatusOf(
        DateTimeOffset? answeredAt, bool queried, DateTimeOffset answerBy, DateTimeOffset now, bool stageClosed) =>
        answeredAt is not null && !queried ? ScoreConfirmationStatus.Confirmed
        : stageClosed ? null
        : queried ? ScoreConfirmationStatus.Queried
        : now < answerBy ? ScoreConfirmationStatus.Waiting
        : null;

    public ScoreTurn? TurnOf(int side, DateTimeOffset now, bool stageClosed) => TurnOf(StatusAt(now, stageClosed), AskedSide, side);

    /// <summary>For a read that takes only these. Null when there's nothing for the side to do.</summary>
    public static ScoreTurn? TurnOf(ScoreConfirmationStatus? status, int? askedSide, int side) => status switch
    {
        ScoreConfirmationStatus.Waiting when side == askedSide => ScoreTurn.Answer,
        ScoreConfirmationStatus.Queried => side == askedSide ? ScoreTurn.Reconsider : ScoreTurn.Decide,
        _ => null,
    };
}
