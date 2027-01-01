using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

/// <summary>
/// Says what happened, never how to say it (ADR-0040). A new kind is a record here, its composer, and its line in
/// AddNotifications.
/// </summary>
public abstract record Notification
{
    public abstract NotificationGroups Group { get; }
}

/// <summary>
/// The Users holding these Players while they're in the Club, each told once, or those who run the Club, the Social or
/// the League. Not RaisedBy, who knows already, unless they acted as a manager and asked to hear it as a player would
/// (<see cref="Domain.User.ToldOfOwnChanges"/>).
/// </summary>
public sealed record NotificationAudience(
    IReadOnlyList<Guid> PlayerIds, Guid ClubId, Guid? RaisedBy, bool Managers = false, Guid? SocialId = null, Guid? LeagueId = null, Guid? UserId = null,
    bool AsManager = false)
{
    public bool IsEmpty => PlayerIds.Count == 0 && !Managers && SocialId is null && LeagueId is null && UserId is null;

    public static NotificationAudience ManagersOf(Guid clubId, Guid? raisedBy) => new([], clubId, raisedBy, Managers: true);

    public static NotificationAudience RunnersOf(Guid socialId, Guid clubId, Guid? raisedBy) => new([], clubId, raisedBy, SocialId: socialId);

    public static NotificationAudience LeagueRunnersOf(Guid leagueId, Guid clubId, Guid? raisedBy) => new([], clubId, raisedBy, LeagueId: leagueId);

    /// <summary>One User, who needn't be in the Club: they asked to be, and the answer was no.</summary>
    public static NotificationAudience Asker(Guid userId, Guid clubId, Guid? raisedBy) =>
        new([], clubId, raisedBy, UserId: userId, AsManager: true);

    public static NotificationAudience HoldersOf(IEnumerable<Guid> playerIds, Guid clubId, Guid? raisedBy, bool asManager) =>
        new([.. playerIds.Distinct()], clubId, raisedBy, AsManager: asManager);
}
