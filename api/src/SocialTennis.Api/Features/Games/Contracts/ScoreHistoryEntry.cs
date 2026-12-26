using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Games.Contracts;

/// <summary>
/// By, for a Manager's change, is their own first Player, or null. Before is null when the Score was entered.
/// </summary>
public record ScoreHistoryEntry(ScoreChangeKind Kind, string? By, DateTimeOffset At, ScoreSnapshot? Before, ScoreSnapshot After);
