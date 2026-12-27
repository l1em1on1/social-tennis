namespace SocialTennis.Api.Features.Coaching.Contracts;

/// <summary>PlayersIn counts everyone; whose they are is their managers' to see, but for the caller's own.</summary>
public record MemberCoachingWeek(DateOnly Date, bool Cancelled, bool Started, int PlayersIn, IReadOnlyList<YourCoachingReply> YourReplies);
