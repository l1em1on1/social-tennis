namespace SocialTennis.Api.Features.Leagues.Contracts;

public record CloseWaitingTeam(Guid TeamId, IReadOnlyList<LadderPlayer> Players);
