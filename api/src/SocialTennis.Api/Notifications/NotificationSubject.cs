namespace SocialTennis.Api.Notifications;

/// <summary>
/// What a <see cref="NotificationMessage"/> is news of: a Game's Date, a Player's invitation to a Social, or one
/// week of a Social. A channel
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

    /// <summary>With <see cref="SocialId"/>, the week: one piece of news for a User, however many of their Players are on its list.</summary>
    public DateOnly? WeekDate { get; private init; }

    public static NotificationSubject Game(Guid gameId) => new() { GameId = gameId };

    public static NotificationSubject Invitation(Guid socialId, Guid playerId) => new() { SocialId = socialId, PlayerId = playerId };

    public static NotificationSubject Week(Guid socialId, DateOnly date) => new() { SocialId = socialId, WeekDate = date };
}
