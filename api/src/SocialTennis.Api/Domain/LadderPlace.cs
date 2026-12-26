namespace SocialTennis.Api.Domain;

/// <summary>
/// Divisions are runs of consecutive places, of sizes the Manager set, so each place stores its own. There is no Bye.
/// </summary>
public class LadderPlace
{
    public Guid StageId { get; set; }

    public Stage Stage { get; set; } = null!;

    public int Position { get; set; }

    public int Division { get; set; }

    /// <summary>
    /// With <see cref="StageId"/> and <see cref="TeamId"/>, keeps the Stage and the Team in one League.
    /// </summary>
    public Guid LeagueId { get; set; }

    public Guid TeamId { get; set; }

    public Team Team { get; set; } = null!;
}
