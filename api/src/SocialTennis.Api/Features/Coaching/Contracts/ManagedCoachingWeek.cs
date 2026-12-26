namespace SocialTennis.Api.Features.Coaching.Contracts;

/// <summary>Players are in the order they said they're in.</summary>
public record ManagedCoachingWeek(DateOnly Date, bool Cancelled, bool Started, IReadOnlyList<CoachingPlayer> Players);
