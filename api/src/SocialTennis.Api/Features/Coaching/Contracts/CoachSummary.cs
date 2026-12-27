namespace SocialTennis.Api.Features.Coaching.Contracts;

public record CoachSummary(Guid Id, string Name, string Email, string? About);
