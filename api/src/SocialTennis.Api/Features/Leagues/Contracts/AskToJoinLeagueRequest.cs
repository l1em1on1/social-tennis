namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>The partner needn't agree in the app: they see the request, and can take it back.</summary>
public record AskToJoinLeagueRequest(Guid? PartnerId = null);
