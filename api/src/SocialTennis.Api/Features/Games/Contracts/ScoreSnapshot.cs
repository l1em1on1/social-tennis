using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.Games.Contracts;

public record ScoreSnapshot(DateOnly PlayedOn, IReadOnlyList<SetScore> Sets, int Winner, bool Retired);
