namespace SocialTennis.Api.Features.Clubs.Contracts;

public record GuestResult(
    Guid GameId, int Place, string? GuestName, string Social, DateOnly Date, int Round, int? CourtNumber,
    int GamesFor, int GamesAgainst, bool Linked);
