using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.Users.Contracts;

public record GetUsersResponse(IReadOnlyList<UserSummary> Users, PageInfo Page);
