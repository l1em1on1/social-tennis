using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Games.Contracts;

public record PlayerScoreTurn(Guid PlayerId, ScoreTurn Turn);
