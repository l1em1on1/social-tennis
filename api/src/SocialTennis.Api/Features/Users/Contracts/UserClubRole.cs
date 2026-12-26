using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Users.Contracts;

public record UserClubRole(Guid ClubId, string ClubName, ClubRoleKind Role);
