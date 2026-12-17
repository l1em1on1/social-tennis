using System.Text.RegularExpressions;

namespace SocialTennis.Api.Domain;

/// <summary>
/// Matches the names in a Club's Past results to its members' Players, by name alone: spaces collapsed and trimmed,
/// capitals ignored, the same in any culture. A name two or more members share is matched to none of them, so a
/// result never counts for the wrong one.
/// </summary>
/// <remarks>
/// Anyone not matched is someone the replay doesn't know, by the name as matched: one id for each, made here, so their
/// games move their own Rating, from <see cref="RatingReplay.StartOf"/>'s for no Level, and their opponents' by it.
/// </remarks>
public sealed partial class PastResultNames
{
    /// <summary>A Player's id by name, or none for a name two or more Players share.</summary>
    private readonly Dictionary<string, Guid?> players = new(StringComparer.OrdinalIgnoreCase);

    private readonly Dictionary<string, Guid> unknown = new(StringComparer.OrdinalIgnoreCase);

    /// <param name="members">The Club's members' Players, with their names.</param>
    public PastResultNames(IEnumerable<(Guid PlayerId, string Name)> members)
    {
        foreach (var (playerId, name) in members)
        {
            var key = KeyOf(name);
            players[key] = players.ContainsKey(key) ? null : playerId;
        }
    }

    /// <summary>A name as it's matched: its spaces collapsed to one and trimmed. Capitals are ignored by the lookup.</summary>
    public static string KeyOf(string name) => Spaces().Replace(name, " ").Trim();

    /// <summary>The Player this name matches, if exactly one.</summary>
    public Guid? PlayerOf(string name) => players.GetValueOrDefault(KeyOf(name));

    /// <summary>Whether two or more Players share this name.</summary>
    public bool IsShared(string name) => players.TryGetValue(KeyOf(name), out var player) && player is null;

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
