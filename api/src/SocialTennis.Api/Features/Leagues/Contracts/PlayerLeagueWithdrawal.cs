using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>
/// One waiting, else a partner leaving at the close, else the accepted one, else the latest declined. PlayerId is null
/// for a Team the Manager withdrew directly.
/// </summary>
public record PlayerLeagueWithdrawal(WithdrawalStatus Status, DateTimeOffset RequestedAt, DateTimeOffset? DecidedAt, Guid? PlayerId = null);
