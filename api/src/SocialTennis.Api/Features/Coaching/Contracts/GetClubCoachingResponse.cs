namespace SocialTennis.Api.Features.Coaching.Contracts;

public record GetClubCoachingResponse(IReadOnlyList<ManagedCoachingSession> Sessions, IReadOnlyList<CoachSummary> Coaches);
