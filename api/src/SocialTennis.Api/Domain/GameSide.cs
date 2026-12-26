namespace SocialTennis.Api.Domain;

/// <summary>
/// Side 1 is the one higher on the ladder. In Foursomes a Side is two Players' Teams of one, paired for this Game only,
/// so it has two rows.
/// </summary>
public class GameSide
{
    public Guid GameId { get; set; }

    public Game Game { get; set; } = null!;

    public int Side { get; set; }

    /// <summary>
    /// With <see cref="GameId"/> and <see cref="TeamId"/>, keeps the Game and the Team in one League.
    /// </summary>
    public Guid LeagueId { get; set; }

    public Guid TeamId { get; set; }

    public Team Team { get; set; } = null!;
}
