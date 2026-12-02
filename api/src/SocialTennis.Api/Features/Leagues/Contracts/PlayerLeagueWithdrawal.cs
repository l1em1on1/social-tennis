using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>
/// The withdrawal request that matters to the Player's Team (#21): one waiting, else the accepted
/// one (they've withdrawn), else the latest declined, so they can see what the Manager decided. Accepted with no request
/// time of the Player's own means the Manager withdrew them directly.
/// </summary>
/// <param name="PlayerId">
/// The Player it names: who asked, or in doubles who leaves at the close (#21 part 4), so one partner reads "you leave"
/// and the other "Bob leaves". None for a Team the Manager withdrew directly.
/// </param>
public record PlayerLeagueWithdrawal(WithdrawalStatus Status, DateTimeOffset RequestedAt, DateTimeOffset? DecidedAt, Guid? PlayerId = null);
