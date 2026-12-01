namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>A League the Player is in, with its current Stage and their Games in it (#42).</summary>
/// <param name="Stage">The current Stage: its Games are due by the end of its EndDate (ADR-0016).</param>
/// <param name="Division">The Player's Division this Stage; none when they aren't on the ladder.</param>
/// <param name="HeldUp">Past its deadline and still open (#10): it waits on the Manager.</param>
/// <param name="UnscoredGames">Games in the whole League this Stage with no Score that aren't marked not played.</param>
/// <param name="OpenTies">Ties in the League that decide who moves, for the Manager to order at close.</param>
/// <param name="Games">
/// The Player's own Games this Stage, in ladder order: their Team's Games still to play, and those already scored that
/// they played, or had a sub play for them (#21 part 4). A scored Game names the partners and opponents it was played by.
/// </param>
/// <param name="PartnersLeaving">Doubles Teams in the League whose partner leaves at this close (#21 part 4): the Manager names each new partner before it closes.</param>
public record PlayerGamesLeague(
    Guid LeagueId,
    string LeagueName,
    string ClubName,
    LeagueStageSummary Stage,
    int? Division,
    bool HeldUp,
    int UnscoredGames,
    int OpenTies,
    IReadOnlyList<PlayerGame> Games,
    int PartnersLeaving = 0);
