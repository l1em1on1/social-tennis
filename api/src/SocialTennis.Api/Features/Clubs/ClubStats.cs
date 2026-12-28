using SocialTennis.Api.Features.Clubs.Contracts;

namespace SocialTennis.Api.Features.Clubs;

/// <summary>Count results once per court or match, separately from the people who played.</summary>
internal sealed class ClubStats
{
    private readonly Dictionary<Guid, ClubPlayerStats> players = [];
    private int results;
    private int games;

    public void CountResult(int first, int second)
    {
        results++;
        games += first + second;
    }

    public void Played(Guid id, string name, bool yours, int outcome, int won, int lost)
    {
        var row = players.GetValueOrDefault(id) ?? new ClubPlayerStats(name, yours, 0, 0, 0, 0, 0);
        players[id] = row with
        {
            Wins = row.Wins + (outcome > 0 ? 1 : 0),
            Draws = row.Draws + (outcome == 0 ? 1 : 0),
            Losses = row.Losses + (outcome < 0 ? 1 : 0),
            GamesFor = row.GamesFor + won,
            GamesAgainst = row.GamesAgainst + lost,
        };
    }

    public GetClubStatsResponse Summary(string name) => new(
        name, results, games,
        [.. players.OrderByDescending(p => p.Value.Wins)
            .ThenByDescending(p => p.Value.GamesFor - p.Value.GamesAgainst)
            .ThenBy(p => p.Value.Name, StringComparer.OrdinalIgnoreCase)
            .ThenBy(p => p.Key).Select(p => p.Value)]);
}
