namespace SocialTennis.Api.Features.Leagues.Contracts;

public record LadderTie(int Division, IReadOnlyList<Guid> TeamIds);
