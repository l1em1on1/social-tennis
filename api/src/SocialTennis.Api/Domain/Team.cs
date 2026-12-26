namespace SocialTennis.Api.Domain;

/// <summary>
/// See CONTEXT.md, Team. In a <see cref="LeagueType.Foursomes"/> League each Player has a Team of one, and partners are
/// paired per Game. A Team's Rating is derived on read, never stored.
/// </summary>
public class Team
{
    public Guid Id { get; set; }

    public Guid LeagueId { get; set; }

    public League League { get; set; } = null!;

    public DateTimeOffset CreatedAt { get; set; }

    public List<LeagueParticipant> Members { get; set; } = [];

    /// <summary>
    /// It stays whole and in its place until the close, so its past Games keep their names, and leaves the ladder then.
    /// </summary>
    public DateTimeOffset? WithdrawnAt { get; set; }

    /// <summary>
    /// The Team's withdrawal requests from before are about the old pair, so its Players aren't shown them.
    /// </summary>
    public DateTimeOffset? PartnerSwappedAt { get; set; }
}
