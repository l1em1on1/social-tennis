namespace SocialTennis.Api.Features.Coaching.Contracts;

/// <summary>Soonest first, the weeks <see cref="ManagedCoachingSession"/> has. Empty for a session that takes no replies.</summary>
public record GetCoachingOtherRepliesResponse(IReadOnlyList<CoachingWeekOtherReplies> Weeks);
