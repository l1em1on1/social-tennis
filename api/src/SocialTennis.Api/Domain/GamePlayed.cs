namespace SocialTennis.Api.Domain;

/// <summary>
/// One Player who played a League Game, recorded when its Score is entered or recorded (#11): who played each Side,
/// Substitutes included. Kept as it was, so a later change to a Team (a partner swap, #21) or to the Game's
/// Substitutes can't rewrite a Game already played. A Game with a Score has one row for each Player in it.
/// </summary>
public class GamePlayed
{
    public Guid LeagueId { get; set; }

    public Guid GameId { get; set; }

    public Game Game { get; set; } = null!;

    public Guid PlayerId { get; set; }

    public Player Player { get; set; } = null!;

    /// <summary>1 or 2.</summary>
    public int Side { get; set; }

    /// <summary>The Team whose place they took on the Side: their own, or the replaced Player's.</summary>
    public Guid TeamId { get; set; }

    public Team Team { get; set; } = null!;

    /// <summary>The regular they stood in for, as a Substitute; none for a regular.</summary>
    public Guid? ReplacedPlayerId { get; set; }

    public Player? ReplacedPlayer { get; set; }
}
