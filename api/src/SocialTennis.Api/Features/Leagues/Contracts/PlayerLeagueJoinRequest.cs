using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Leagues.Contracts;

public record PlayerLeagueJoinRequest(
    LeagueJoinRequestStatus Status,
    DateTimeOffset RequestedAt,
    DateTimeOffset? DecidedAt,
    string? PartnerName);
