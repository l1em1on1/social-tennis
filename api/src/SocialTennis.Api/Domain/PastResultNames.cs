using System.Text.RegularExpressions;

namespace SocialTennis.Api.Domain;

/// <summary>
/// Matches the names in a Club's Past results to its Players: first to the Player saving bound the name to
/// (<see cref="PastResultPlayer"/>), and otherwise by name alone, spaces collapsed and trimmed, capitals ignored, the same
/// in any culture. A name two or more Players share, and no one was picked for, is matched to none of them, so a result
/// never counts for the wrong one.
/// </summary>
/// <remarks>
/// Anyone not matched is someone the replay doesn't know, by the name as matched: one id for each, made here, so their
/// games move their own Rating, from <see cref="RatingFormula.StartOf"/>'s for no Level, and their opponents' by it.
/// </remarks>
public sealed partial class PastResultNames
{
    /// <summary>The Players with each name.</summary>
    private readonly Dictionary<string, List<Guid>> players = new(StringComparer.OrdinalIgnoreCase);

    private readonly Dictionary<string, Guid> bound = new(StringComparer.OrdinalIgnoreCase);

    private readonly Dictionary<string, Guid> unknown = new(StringComparer.OrdinalIgnoreCase);

    /// <param name="players">The Players the names may be: the Club's members and unclaimed Players, with their names.</param>
    /// <param name="bound">The names saving bound to a Player, whatever the Players' names are now.</param>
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

    /// <summary>A name as it's matched: its spaces collapsed to one and trimmed. Capitals are ignored by the lookup.</summary>
    public static string KeyOf(string name) => Spaces().Replace(name, " ").Trim();

    /// <summary>The Player this name is: the one it's bound to, or else the only one with it.</summary>
    public Guid? PlayerOf(string name) =>
        bound.TryGetValue(KeyOf(name), out var player) ? player
        : PlayersNamed(name) is [var only] ? only
        : null;

    /// <summary>The Players with this name, bound or not.</summary>
    public IReadOnlyList<Guid> PlayersNamed(string name) => players.GetValueOrDefault(KeyOf(name)) ?? [];

    /// <summary>Whether two or more Players share this name, and it isn't bound to one of them.</summary>
    public bool IsShared(string name) => PlayerOf(name) is null && PlayersNamed(name).Count > 1;

    /// <summary>Who this name is in the replay: the Player it matches, or else the same new id for it each time.</summary>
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
