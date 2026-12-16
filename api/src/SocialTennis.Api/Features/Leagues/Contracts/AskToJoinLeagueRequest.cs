namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <param name="PartnerId">
/// In a doubles League, the Club member they ask to join with: another Player, omitted to ask alone. The partner
/// needn't agree in the app: they see the request and can take it back.
/// </param>
public record AskToJoinLeagueRequest(Guid? PartnerId = null);
