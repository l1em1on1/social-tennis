namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>
/// A Club member a Player could ask to join a doubles League with. Only a
/// name: email addresses are for joining the Club.
/// </summary>
public record LeaguePartner(Guid PlayerId, string Name);
