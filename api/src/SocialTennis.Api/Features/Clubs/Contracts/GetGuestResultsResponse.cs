using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.Clubs.Contracts;

public record GetGuestResultsResponse(string PlayerName, IReadOnlyList<GuestResult> Results, PageInfo Page);

public record GuestResult(
    Guid GameId, int Place, string? GuestName, string Social, DateOnly Date, int Round, int Court,
    int GamesFor, int GamesAgainst, bool Linked);
