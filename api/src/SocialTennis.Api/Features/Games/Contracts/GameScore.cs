using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.Games.Contracts;

/// <summary>
/// PlayedOn is in the Club's time zone (ADR-0016). SubmittedBy, when a Manager recorded it, is their own first Player,
/// or null. A correction or an override sends Version back (ADR-0018). Confirmation is null when nobody was asked, or
/// nobody answered in time.
/// </summary>
public record GameScore(
    DateOnly PlayedOn,
    IReadOnlyList<SetScore> Sets,
    int Winner,
    bool Retired,
    string? SubmittedBy,
    bool RecordedByManager,
    DateTimeOffset SubmittedAt,
    uint Version,
    GameScoreConfirmation? Confirmation = null);
