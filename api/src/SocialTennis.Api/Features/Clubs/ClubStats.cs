using SocialTennis.Api.Features.Clubs.Contracts;

namespace SocialTennis.Api.Features.Clubs;

/// <summary>Count results once per court or match, separately from the people who played.</summary>
internal sealed class ClubStats
{
    private readonly Dictionary<(Guid? Id, string? Name), int> events = [];
    private readonly Dictionary<Guid, ClubPlayerStats> players = [];

    public IEnumerable<Guid> PlayerIds => players.Keys;

    public void CountResult(Guid? id, string? name)
    {
        var key = (id, name);
        events[key] = events.GetValueOrDefault(key) + 1;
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

    public ClubResults Summary() => new(
        events.Values.Sum(),
        [.. events.OrderByDescending(e => e.Value).ThenBy(e => e.Key.Name, StringComparer.OrdinalIgnoreCase)
            .ThenBy(e => e.Key.Id).Select(e => new ClubEventTotal(e.Key.Name, e.Value))],
        [.. players.OrderByDescending(p => p.Value.Wins)
            .ThenByDescending(p => p.Value.GamesFor - p.Value.GamesAgainst)
            .ThenBy(p => p.Value.Name, StringComparer.OrdinalIgnoreCase)
            .ThenBy(p => p.Key).Select(p => p.Value)]);
}
