namespace SocialTennis.Api.Notifications;

/// <summary>
/// What a <see cref="NotificationMessage"/> is news of: a Game's Date, or a Player's invitation to a Social. A channel
/// that keeps messages keeps one per User for each, linked to the thing itself, so it goes when that does.
/// </summary>
public sealed record NotificationSubject
{
    private NotificationSubject()
    {
    }

    public Guid? GameId { get; private init; }

    public Guid? SocialId { get; private init; }

    /// <summary>The Player invited: a parent and a child invited to one Social are two pieces of news for one User.</summary>
    public Guid? PlayerId { get; private init; }

    public static NotificationSubject Game(Guid gameId) => new() { GameId = gameId };

    public static NotificationSubject Invitation(Guid socialId, Guid playerId) => new() { SocialId = socialId, PlayerId = playerId };
}
