namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>A withdrawal request waiting on the Manager.</summary>
/// <param name="TeamId">The Team that would leave the ladder.</param>
/// <param name="PlayerName">Whose request it is.</param>
/// <param name="PlayerId">Who asked, so the Manager can swap them out of a doubles Team instead.</param>
public record LeagueWithdrawalSummary(Guid Id, Guid TeamId, string PlayerName, DateTimeOffset RequestedAt, Guid? PlayerId = null);
