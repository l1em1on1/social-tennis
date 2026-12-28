namespace SocialTennis.Api.Features.Clubs.Contracts;

public record ClubPlayerStats(
    string Name,
    bool Yours,
    int Wins,
    int Draws,
    int Losses,
    int GamesFor,
    int GamesAgainst);
