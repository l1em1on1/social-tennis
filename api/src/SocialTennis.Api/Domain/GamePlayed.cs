namespace SocialTennis.Api.Domain;

/// <summary>
/// Kept as it was, so a later partner swap, or change to the Game's Substitutes, can't rewrite a Game already played.
/// </summary>
public class GamePlayed
{
    public Guid LeagueId { get; set; }

    public Guid GameId { get; set; }

    public Game Game { get; set; } = null!;

    public Guid PlayerId { get; set; }

    public Player Player { get; set; } = null!;

    public int Side { get; set; }

    /// <summary>Their own, or the replaced Player's.</summary>
    public Guid TeamId { get; set; }

    public Team Team { get; set; } = null!;

    public Guid? ReplacedPlayerId { get; set; }

    public Player? ReplacedPlayer { get; set; }
}
