namespace SocialTennis.Api.Domain;

public class LeagueParticipant
{
    public Guid LeagueId { get; set; }

    public League League { get; set; } = null!;

    public Guid PlayerId { get; set; }

    public Player Player { get; set; } = null!;

    /// <summary>
    /// The request time for an approved request, the add time for a Manager's add. Breaks ties in the proposed starting
    /// ladder.
    /// </summary>
    public DateTimeOffset JoinedAt { get; set; }

    /// <summary>
    /// Null in a doubles League until they're paired. With <see cref="LeagueId"/> it references the Team, so the Team
    /// is always of this League.
    /// </summary>
    public Guid? TeamId { get; set; }

    public Team? Team { get; set; }
}
