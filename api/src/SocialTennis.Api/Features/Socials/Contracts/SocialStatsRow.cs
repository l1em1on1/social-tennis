namespace SocialTennis.Api.Features.Socials.Contracts;

public record SocialStatsRow(
    string Name,
    bool Yours,
    DateOnly? GuestDate,
    int Weeks,
    int Wins,
    int Draws,
    int Losses,
    int GamesFor,
    int GamesAgainst);
