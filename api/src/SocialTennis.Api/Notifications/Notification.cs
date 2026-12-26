using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

/// <summary>
/// Says what happened, never how to say it (ADR-0040). A new kind is a record here, its composer, and its line in
/// AddNotifications.
/// </summary>
public abstract record Notification
{
    public abstract NotificationGroups Group { get; }

    public virtual Guid? MutedWithSocial => null;
}

/// <summary>
/// The Users holding these Players while they're in the Club, each told once, or those who run the Club, the Social or
/// the League. Never RaisedBy, who knows already.
/// </summary>
public sealed record NotificationAudience(
    IReadOnlyList<Guid> PlayerIds, Guid ClubId, Guid? RaisedBy, bool Managers = false, Guid? SocialId = null, Guid? LeagueId = null, Guid? UserId = null)
{
    public bool IsEmpty => PlayerIds.Count == 0 && !Managers && SocialId is null && LeagueId is null && UserId is null;

    public static NotificationAudience ManagersOf(Guid clubId, Guid? raisedBy) => new([], clubId, raisedBy, Managers: true);

    public static NotificationAudience RunnersOf(Guid socialId, Guid clubId, Guid? raisedBy) => new([], clubId, raisedBy, SocialId: socialId);

    public static NotificationAudience LeagueRunnersOf(Guid leagueId, Guid clubId, Guid? raisedBy) => new([], clubId, raisedBy, LeagueId: leagueId);

    /// <summary>One User, who needn't be in the Club: they asked to be, and the answer was no.</summary>
    public static NotificationAudience Asker(Guid userId, Guid clubId, Guid? raisedBy) => new([], clubId, raisedBy, UserId: userId);

    public static NotificationAudience HoldersOf(IEnumerable<Guid> playerIds, Guid clubId, Guid? raisedBy) =>
        new([.. playerIds.Distinct()], clubId, raisedBy);
}
