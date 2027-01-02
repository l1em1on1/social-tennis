namespace SocialTennis.Api.Notifications;

/// <summary>A channel that keeps messages keeps one per User for each.</summary>
public sealed record NotificationSubject
{
    private NotificationSubject()
    {
    }

    public Guid? GameId { get; private init; }

    public Guid? SocialId { get; private init; }

    /// <summary>
    /// Alone, its Stage. With <see cref="PlayerId"/>, that Player's request to join it, or to withdraw.
    /// </summary>
    public Guid? LeagueId { get; private init; }

    /// <summary>
    /// With <see cref="PlayerId"/>, the Club they ask to join, or are in. With <see cref="TakenOffPlayerId"/>, one that
    /// declined them. With <see cref="WeekDate"/>, the Social's own: the news is for those who run it.
    /// </summary>
    public Guid? ClubId { get; private init; }

    /// <summary>With <see cref="GameId"/>, the Substitute. With <see cref="SocialId"/>, the Player invited.</summary>
    public Guid? PlayerId { get; private init; }

    public DateOnly? WeekDate { get; private init; }

    /// <summary>Kept so the news can be taken back when one of them moves.</summary>
    public IReadOnlyList<Guid>? PlacePlayerIds { get; private init; }

    /// <summary>Off the week's list, or declined by <see cref="ClubId"/>.</summary>
    public Guid? TakenOffPlayerId { get; private init; }

    /// <summary>What the list filled before, so the news goes once it does again.</summary>
    public int? CourtsToFill { get; private init; }

    /// <summary>The week takes replies, or needs players: those not on its list see it too.</summary>
    public bool IsOpening { get; private init; }

    /// <summary>With <see cref="WeekDate"/>, its week.</summary>
    public Guid? CoachingSessionId { get; private init; }

    public Guid? ChallengeId { get; private init; }

    public static NotificationSubject Game(Guid gameId) => new() { GameId = gameId };

    /// <summary>Apart from the Game's own news, which a parent may have for another of their Players in it.</summary>
    public static NotificationSubject Substitute(Guid gameId, Guid playerId) => new() { GameId = gameId, PlayerId = playerId };

    public static NotificationSubject Invitation(Guid socialId, Guid playerId) => new() { SocialId = socialId, PlayerId = playerId };

    public static NotificationSubject Membership(Guid clubId, Guid playerId) => new() { ClubId = clubId, PlayerId = playerId };

    /// <summary>Their membership has gone with it, so it isn't linked to one.</summary>
    public static NotificationSubject Declined(Guid clubId, Guid playerId) => new() { ClubId = clubId, TakenOffPlayerId = playerId };

    public static NotificationSubject League(Guid leagueId) => new() { LeagueId = leagueId };

    public static NotificationSubject LeagueEntry(Guid leagueId, Guid playerId) => new() { LeagueId = leagueId, PlayerId = playerId };

    public static NotificationSubject Week(Guid socialId, DateOnly date) => new() { SocialId = socialId, WeekDate = date };

    public static NotificationSubject Opening(Guid socialId, DateOnly date) =>
        new() { SocialId = socialId, WeekDate = date, IsOpening = true };

    public static NotificationSubject Place(Guid socialId, DateOnly date, IReadOnlyList<Guid> playerIds) =>
        new() { SocialId = socialId, WeekDate = date, PlacePlayerIds = playerIds };

    /// <summary>
    /// Apart from the week's other news in the app, which may be of another Player of theirs; on a phone, the two
    /// replace each other.
    /// </summary>
    public static NotificationSubject TakenOff(Guid socialId, DateOnly date, Guid playerId) =>
        new() { SocialId = socialId, WeekDate = date, TakenOffPlayerId = playerId };

    public static NotificationSubject Coaching(Guid sessionId, DateOnly date) => new() { CoachingSessionId = sessionId, WeekDate = date };

    public static NotificationSubject Challenge(Guid challengeId) => new() { ChallengeId = challengeId };

    public static NotificationSubject Gap(Guid socialId, Guid clubId, DateOnly date, int? courtsToFill) =>
        new() { SocialId = socialId, ClubId = clubId, WeekDate = date, CourtsToFill = courtsToFill };
}
