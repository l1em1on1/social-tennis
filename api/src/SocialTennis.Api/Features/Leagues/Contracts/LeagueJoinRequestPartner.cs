using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Leagues.Contracts;

public record LeagueJoinRequestPartner(Guid PlayerId, string Name, string? Email, int Rating, PlayerGender? Gender);
