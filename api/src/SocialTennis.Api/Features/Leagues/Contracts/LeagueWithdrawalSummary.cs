namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>PlayerId is who asked, so the Manager can swap them out of a doubles Team instead.</summary>
public record LeagueWithdrawalSummary(Guid Id, Guid TeamId, string PlayerName, DateTimeOffset RequestedAt, Guid? PlayerId = null);
