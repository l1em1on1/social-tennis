namespace SocialTennis.Api.Notifications;

/// <summary>
/// What a <see cref="NotificationMessage"/> is news of: a Game's Date or Score, a Player standing in for one, a Player's
/// invitation to a Social, one week of a Social, a Player's request to join a Club or a League, or a League's Stage. A channel that keeps messages keeps one per User for each, linked to
/// the thing itself, so it goes when that does.
/// </summary>
public sealed record NotificationSubject
{
    private NotificationSubject()
    {
    }

    public Guid? GameId { get; private init; }

    public Guid? SocialId { get; private init; }

    /// <summary>On its own, the League, whose Stage opened. With <see cref="PlayerId"/>, that Player's request to join it, or to withdraw, waiting or answered.</summary>
    public Guid? LeagueId { get; private init; }

    /// <summary>
    /// With <see cref="PlayerId"/>, the Club that Player asks to join, or is in now. With <see cref="TakenOffPlayerId"/>, one that declined them. With <see cref="WeekDate"/>, the Social's own: the
    /// news is for those who run it, apart from what they hear as a Player on its list.
    /// </summary>
    public Guid? ClubId { get; private init; }

    /// <summary>With <see cref="GameId"/>, the Player who stands in, or was to. With <see cref="SocialId"/>, the Player invited: a parent and a child invited to one Social are two pieces of news for one User.</summary>
    public Guid? PlayerId { get; private init; }

    /// <summary>With <see cref="SocialId"/>, the week: one piece of news for a User, however many of their Players are on its list.</summary>
    public DateOnly? WeekDate { get; private init; }

    /// <summary>The Players whose place on the week it tells of, kept with it so it can be taken back when one of them moves.</summary>
    public IReadOnlyList<Guid>? PlacePlayerIds { get; private init; }

    /// <summary>The Player taken off the week's list, or whom <see cref="ClubId"/> declined, kept with it since they aren't there to say whose it is.</summary>
    public Guid? TakenOffPlayerId { get; private init; }

    /// <summary>How many courts a week short of one filled before, kept with it so it goes once the list fills them again.</summary>
    public int? CourtsToFill { get; private init; }

    /// <summary>It says the week takes replies, or needs players, kept with it since those not on its list see it too.</summary>
    public bool IsOpening { get; private init; }

    public static NotificationSubject Game(Guid gameId) => new() { GameId = gameId };

    /// <summary>
    /// Whether this Player stands in for someone in a Game: named, or not needed any more, the later in the other's
    /// place. Apart from the Game's own news, which a parent may have for another of their Players in it.
    /// </summary>
    public static NotificationSubject Substitute(Guid gameId, Guid playerId) => new() { GameId = gameId, PlayerId = playerId };

    public static NotificationSubject Invitation(Guid socialId, Guid playerId) => new() { SocialId = socialId, PlayerId = playerId };

    public static NotificationSubject Membership(Guid clubId, Guid playerId) => new() { ClubId = clubId, PlayerId = playerId };

    /// <summary>A Club that declined a Player's request. Their membership has gone with it, so it isn't linked to one.</summary>
    public static NotificationSubject Declined(Guid clubId, Guid playerId) => new() { ClubId = clubId, TakenOffPlayerId = playerId };

    /// <summary>The League's Stage: the next one's news replaces it.</summary>
    public static NotificationSubject League(Guid leagueId) => new() { LeagueId = leagueId };

    /// <summary>A Player's request to join the League, or to withdraw from it: its answer, and for those who run it, that it waits.</summary>
    public static NotificationSubject LeagueEntry(Guid leagueId, Guid playerId) => new() { LeagueId = leagueId, PlayerId = playerId };

    public static NotificationSubject Week(Guid socialId, DateOnly date) => new() { SocialId = socialId, WeekDate = date };

    /// <summary>The week takes replies, or needs players. News of the week like any other, so the next about it replaces this.</summary>
    public static NotificationSubject Opening(Guid socialId, DateOnly date) =>
        new() { SocialId = socialId, WeekDate = date, IsOpening = true };

    /// <summary>Whether these Players have a place. News of the week like any other, so it replaces a User's last about it.</summary>
    public static NotificationSubject Place(Guid socialId, DateOnly date, IReadOnlyList<Guid> playerIds) =>
        new() { SocialId = socialId, WeekDate = date, PlacePlayerIds = playerIds };

    /// <summary>
    /// A Player taken off the list. Apart from the week's other news in the app, which may be of another Player of theirs;
    /// on a phone, the two replace each other.
    /// </summary>
    public static NotificationSubject TakenOff(Guid socialId, DateOnly date, Guid playerId) =>
        new() { SocialId = socialId, WeekDate = date, TakenOffPlayerId = playerId };

    /// <summary>A week short of players, for those who run its Social.</summary>
    public static NotificationSubject Gap(Guid socialId, Guid clubId, DateOnly date, int? courtsToFill) =>
        new() { SocialId = socialId, ClubId = clubId, WeekDate = date, CourtsToFill = courtsToFill };
}
