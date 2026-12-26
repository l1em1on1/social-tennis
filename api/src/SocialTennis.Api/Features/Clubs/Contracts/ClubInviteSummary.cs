namespace SocialTennis.Api.Features.Clubs.Contracts;

/// <summary>One that hasn't let anyone in yet: an invite is used up as it does.</summary>
public record ClubInviteSummary(Guid Id, string Email, DateTimeOffset InvitedAt);
