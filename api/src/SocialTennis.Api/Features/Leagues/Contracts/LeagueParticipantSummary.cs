using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>Email is null for a Former player. TeamId is null for a doubles Player not yet paired.</summary>
public record LeagueParticipantSummary(
    Guid PlayerId,
    string Name,
    string? Email,
    int Rating,
    DateTimeOffset JoinedAt,
    PlayerGender? Gender,
    Guid? TeamId);
