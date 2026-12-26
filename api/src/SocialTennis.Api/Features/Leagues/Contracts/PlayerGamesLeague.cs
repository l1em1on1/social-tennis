namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>
/// Standing is null before a Game in the Division has a Score. UnscoredGames, OpenTies, PartnersLeaving and
/// QueriedScores are the whole League's. A scored Game names those it was played by.
/// </summary>
public record PlayerGamesLeague(
    Guid LeagueId,
    string LeagueName,
    string ClubName,
    LeagueStageSummary Stage,
    int? Division,
    PlayerGamesStanding? Standing,
    bool HeldUp,
    int UnscoredGames,
    int OpenTies,
    IReadOnlyList<PlayerGame> Games,
    int PartnersLeaving = 0,
    int QueriedScores = 0);
