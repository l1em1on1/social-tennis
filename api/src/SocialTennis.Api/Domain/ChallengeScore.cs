namespace SocialTennis.Api.Domain;

/// <summary>
/// What one side says the score was, which counts for nothing until it's approved: by the other side, or by
/// <see cref="AnswerBy"/> with no answer. The other side's own version replaces it, and then asks this side.
/// </summary>
public class ChallengeScore
{
    public const int DaysToAnswer = 3;

    public Guid ChallengeId { get; set; }

    public Challenge Challenge { get; set; } = null!;

    /// <summary>In the order played. When the score is the games each side won, one Set holding them.</summary>
    public List<ScoreSet> Sets { get; set; } = [];

    /// <summary>Null when the sides won as many games each.</summary>
    public int? Winner { get; set; }

    public bool Retired { get; set; }

    public int EnteredSide { get; set; }

    public Guid? EnteredById { get; set; }

    public Player? EnteredBy { get; set; }

    public DateTimeOffset EnteredAt { get; set; }

    /// <summary>Null once either side has queried a score: from then on only a yes approves one.</summary>
    public DateTimeOffset? AnswerBy { get; set; }

    public DateTimeOffset? ConfirmedAt { get; set; }

    /// <summary>Postgres's xmin (ADR-0018).</summary>
    public uint Version { get; set; }

    public int AskedSide => 3 - EnteredSide;

    /// <summary>With no format, its one Set is the games each side won.</summary>
    public (int First, int Second) GamesOf(ScoreFormat? format) =>
        format is null ? (Sets[0].First, Sets[0].Second) : Standings.GamesOf(format, Sets);

    /// <summary>ChallengeQueries.Approved is the same rule for a query: change one with the other.</summary>
    public ChallengeScoreStatus StatusAt(DateTimeOffset now) =>
        ConfirmedAt is not null || AnswerBy <= now ? ChallengeScoreStatus.Approved
        : AnswerBy is null ? ChallengeScoreStatus.Queried
        : ChallengeScoreStatus.Waiting;
}
