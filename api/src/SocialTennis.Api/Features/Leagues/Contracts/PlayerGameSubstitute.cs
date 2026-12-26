namespace SocialTennis.Api.Features.Leagues.Contracts;

public record PlayerGameSubstitute(string Name, Guid SubForPlayerId, string SubFor);
