namespace SocialTennis.Api.Domain;

/// <summary>See CONTEXT.md.</summary>
public class Challenge
{
    /// <summary>How far ahead its date can be.</summary>
    public const int DaysAhead = 30;

    /// <summary>The most one Player can have made that are still to come.</summary>
    public const int MaxToCome = 10;

    /// <summary>After it ended, or after its date (ADR-0024).</summary>
    public const int DaysKept = 30;

    public Guid Id { get; set; }

    public Guid ClubId { get; set; }

    public Club Club { get; set; } = null!;

    public ChallengeKind Kind { get; set; }

    public DateOnly Date { get; set; }

    /// <summary>In the Club's time zone.</summary>
    public TimeOnly? StartTime { get; set; }

    public string? Court { get; set; }

    /// <summary>Null when the score is the games each side won.</summary>
    public ScoreFormat? ScoreFormat { get; set; }

    public Guid CreatedById { get; set; }

    public Player CreatedBy { get; set; } = null!;

    public DateTimeOffset CreatedAt { get; set; }

    public ChallengeEnding? Ending { get; set; }

    public DateTimeOffset? EndedAt { get; set; }

    /// <summary>Null when it ended because one of its Players left the Club.</summary>
    public Guid? EndedById { get; set; }

    public Player? EndedBy { get; set; }

    public List<ChallengePlayer> Players { get; set; } = [];

    public ChallengeScore? Score { get; set; }

    /// <summary>
    /// Today is the Club's. ChallengeQueries.Live is the same rule for a query, less those with an approved score: change
    /// one with the other.
    /// </summary>
    public ChallengeState StateOn(DateOnly today) => Ending switch
    {
        ChallengeEnding.Declined => ChallengeState.Declined,
        ChallengeEnding.Cancelled => ChallengeState.Cancelled,
        _ when Players.All(p => p.AcceptedAt is not null) => ChallengeState.On,
        _ => Date < today ? ChallengeState.Expired : ChallengeState.Waiting,
    };
}
