using System.Text.RegularExpressions;

namespace SocialTennis.Api.Domain;

/// <summary>
/// First the Player saving bound the name to, and otherwise by name alone, spaces collapsed and trimmed, capitals
/// ignored. A name two or more Players share, and no one was picked for, is matched to none of them, so a result never
/// counts for the wrong one. Anyone not matched gets one new id each, so their games still move their opponents'
/// Ratings.
/// </summary>
public sealed partial class PastResultNames
{
    private readonly Dictionary<string, List<Guid>> players = new(StringComparer.OrdinalIgnoreCase);

    private readonly Dictionary<string, Guid> bound = new(StringComparer.OrdinalIgnoreCase);

    private readonly Dictionary<string, Guid> unknown = new(StringComparer.OrdinalIgnoreCase);

    /// <summary>Bound names are matched whatever the Players' names are now.</summary>
    public PastResultNames(IEnumerable<(Guid PlayerId, string Name)> players, IEnumerable<(string Name, Guid PlayerId)> bound)
    {
        foreach (var (playerId, name) in players)
        {
            var key = KeyOf(name);
            if (!this.players.TryGetValue(key, out var named))
            {
                this.players[key] = named = [];
            }

            named.Add(playerId);
        }

        foreach (var (name, playerId) in bound)
        {
            this.bound[KeyOf(name)] = playerId;
        }
    }

    /// <summary>
    /// For asking about a new file: a name another Player has now is shared with whoever the last file gave it to, so that
    /// choice is asked about again rather than lost. A name no one has stays new.
    /// </summary>
    public static PastResultNames Asking(IReadOnlyCollection<(Guid PlayerId, string Name)> players, IEnumerable<(string Name, Guid PlayerId)> earlier)
    {
        var today = new PastResultNames(players, []);
        var given = earlier.Where(e =>
            today.PlayersNamed(e.Name) is { Count: > 0 } named && !named.Contains(e.PlayerId) && players.Any(p => p.PlayerId == e.PlayerId));
        return new PastResultNames(players.Concat(given.Select(e => (e.PlayerId, e.Name))), []);
    }

    /// <summary>Capitals are ignored by the lookup.</summary>
    public static string KeyOf(string name) => Spaces().Replace(name, " ").Trim();

    public Guid? PlayerOf(string name) =>
        bound.TryGetValue(KeyOf(name), out var player) ? player
        : PlayersNamed(name) is [var only] ? only
        : null;

    public IReadOnlyList<Guid> PlayersNamed(string name) => players.GetValueOrDefault(KeyOf(name)) ?? [];

    /// <summary>Several Players have it, and it isn't bound to one of them.</summary>
    public bool IsShared(string name) => PlayerOf(name) is null && PlayersNamed(name).Count > 1;

    public bool HasOnePlayerTwice(PastResult game)
    {
        var matched = game.Home.Concat(game.Away).Select(PlayerOf).OfType<Guid>().ToList();
        return matched.Distinct().Count() < matched.Count;
    }

    /// <summary>The Player it matches, or else the same new id for it each time.</summary>
    public Guid IdOf(string name)
    {
        if (PlayerOf(name) is { } player)
        {
            return player;
        }

        var key = KeyOf(name);
        if (!unknown.TryGetValue(key, out var id))
        {
            id = Guid.NewGuid();
            unknown[key] = id;
        }

        return id;
    }

    [GeneratedRegex(@"\s+")]
    private static partial Regex Spaces();
}
