using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.Leagues.Contracts;

public record LadderGameScore(int Winner, bool Retired, IReadOnlyList<SetScore> Sets);
