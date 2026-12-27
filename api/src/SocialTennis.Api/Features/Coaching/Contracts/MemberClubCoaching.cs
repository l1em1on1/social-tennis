namespace SocialTennis.Api.Features.Coaching.Contracts;

public record MemberClubCoaching(Guid Id, string Name, IReadOnlyList<MemberCoachingSession> Sessions, IReadOnlyList<CoachSummary> Coaches);
