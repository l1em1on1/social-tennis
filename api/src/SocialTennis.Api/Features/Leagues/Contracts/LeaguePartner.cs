namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>No email: those are for joining the Club.</summary>
public record LeaguePartner(Guid PlayerId, string Name);
