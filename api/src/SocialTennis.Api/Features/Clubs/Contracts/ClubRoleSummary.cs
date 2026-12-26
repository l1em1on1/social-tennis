using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Clubs.Contracts;

/// <summary>Email is there since a manager needn't hold a Player.</summary>
public record ClubRoleSummary(Guid UserId, string Email, ClubRoleKind Role);
