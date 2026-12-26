using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Leagues.Contracts;

public record LeagueJoinRequestSummary(
    Guid PlayerId,
    string Name,
    string Email,
    int Rating,
    PlayerGender? Gender,
    LeagueJoinRequestPartner? Partner,
    LeagueJoinRequestStatus Status,
    DateTimeOffset RequestedAt,
    DateTimeOffset? DecidedAt);
