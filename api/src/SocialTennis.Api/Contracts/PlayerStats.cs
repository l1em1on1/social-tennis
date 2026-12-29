namespace SocialTennis.Api.Contracts;

public record PlayerStats(
    string Name,
    bool Yours,
    int Wins,
    int Draws,
    int Losses,
    int GamesFor,
    int GamesAgainst);
