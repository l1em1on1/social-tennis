using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.Clubs.Contracts;

public record GetGuestResultsResponse(string PlayerName, bool Former, IReadOnlyList<GuestResult> Results, PageInfo Page);
