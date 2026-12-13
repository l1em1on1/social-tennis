namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>A League the Player is in, with its current Stage and their Games in it.</summary>
/// <param name="Stage">The current Stage: its Games are due by the end of its EndDate (ADR-0016).</param>
/// <param name="Division">The Player's Division this Stage; none when they aren't on the ladder.</param>
/// <param name="Standing">
/// Where they stand in the Division so far; none with no Division, or before a Game in it has a Score, when nobody's
/// rank means anything yet and the ladder shows none.
/// </param>
/// <param name="HeldUp">Past its deadline and still open: it waits on the Manager.</param>
/// <param name="UnscoredGames">Games in the whole League this Stage with no Score that aren't marked not played.</param>
/// <param name="OpenTies">Ties in the League that decide who moves, for the Manager to order at close.</param>
/// <param name="Games">
/// The Player's own Games this Stage, in ladder order: their Team's Games still to play, and those already scored that
/// they played, or had a sub play for them. A scored Game names the partners and opponents it was played by.
/// </param>
/// <param name="PartnersLeaving">Doubles Teams in the League whose partner leaves at this close: the Manager names each new partner before it closes.</param>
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
    int PartnersLeaving = 0);
