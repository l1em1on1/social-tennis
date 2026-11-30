namespace SocialTennis.Api.Domain;

/// <summary>
/// A Player standing in for a Team's regular Player in one League Game (#11; CONTEXT.md, Substitute): one-off, so
/// the Team is unchanged for every other Game. A regular on the replaced Player's Side, or a Manager who runs the
/// League, names them, and may change or remove them until the Game has a Score. Then who played is recorded
/// (<see cref="GamePlayed"/>) and this row no longer decides anything.
/// </summary>
/// <remarks>
/// One per regular replaced, and a Player stands in once per Game. Kept in its Game's League, as the Game's Sides
/// are; goes with the Game (a Manager's move deletes a Team's unscored Games, #10).
/// </remarks>
public class GameSubstitute
{
    public Guid LeagueId { get; set; }

    public Guid GameId { get; set; }

    public Game Game { get; set; } = null!;

    /// <summary>The regular Player who won't play this Game.</summary>
    public Guid ReplacedPlayerId { get; set; }

    public Player ReplacedPlayer { get; set; } = null!;

    /// <summary>Who plays in their place: a member of the League's Club when named.</summary>
    public Guid SubstitutePlayerId { get; set; }

    public Player SubstitutePlayer { get; set; } = null!;

    /// <summary>The regular who named them; none when a Manager did.</summary>
    public Guid? NamedByPlayerId { get; set; }

    /// <summary>The User who named them; none once that account is deleted (#116).</summary>
    public Guid? NamedByUserId { get; set; }

    public DateTimeOffset NamedAt { get; set; }
}
