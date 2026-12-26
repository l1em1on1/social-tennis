namespace SocialTennis.Api.Domain;

/// <summary>
/// For one Game, so the Team is unchanged for every other. Once the Game has a Score, who played is
/// <see cref="GamePlayed"/>, and this row no longer decides anything.
/// </summary>
public class GameSubstitute
{
    public Guid LeagueId { get; set; }

    public Guid GameId { get; set; }

    public Game Game { get; set; } = null!;

    public Guid ReplacedPlayerId { get; set; }

    public Player ReplacedPlayer { get; set; } = null!;

    public Guid SubstitutePlayerId { get; set; }

    public Player SubstitutePlayer { get; set; } = null!;

    /// <summary>Null when a Manager did.</summary>
    public Guid? NamedByPlayerId { get; set; }

    public Guid? NamedByUserId { get; set; }

    public DateTimeOffset NamedAt { get; set; }
}
