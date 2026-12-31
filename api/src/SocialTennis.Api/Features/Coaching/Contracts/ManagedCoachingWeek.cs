using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.Coaching.Contracts;

/// <summary>Players are those in, and Maybes take no place. Each is in the order they said so.</summary>
public record ManagedCoachingWeek(
    DateOnly Date, bool Cancelled, bool Started, IReadOnlyList<NamedPlayer> Players, IReadOnlyList<NamedPlayer> Maybes);
