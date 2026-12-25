using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

/// <summary>
/// Something that happened that Users should hear about (CONTEXT.md, Notification; ADR-0040): one record per kind,
/// such as <see cref="GameDateAgreed"/>, holding the facts of the event. Feature code raises it through
/// <see cref="Notifier"/>; its composer (<see cref="INotificationComposer"/>) writes what it says, and each
/// <see cref="INotificationChannel"/> renders that.
/// </summary>
/// <remarks>
/// It says what happened, never how to say it: no wording, no address, no channel. A new kind is a record here, a
/// <see cref="NotificationComposer{T}"/> for it, and its line in <c>AddNotifications</c>; no channel changes.
/// </remarks>
public abstract record Notification
{
    /// <summary>The one group whose switch turns this kind off for a User, on every channel.</summary>
    public abstract NotificationGroups Group { get; }

    /// <summary>The Social whose own switch turns this kind off for a User too (<see cref="SocialMute"/>); none for most kinds.</summary>
    public virtual Guid? MutedWithSocial => null;
}

/// <summary>
/// Who a <see cref="Notification"/> is for. Most are for the Users holding these Players (CONTEXT.md, User and Player), each
/// once, however many of the Players they hold, while the Players are in the Club it happened in. A Former player,
/// held by nobody, is told nothing, nor is a Player removed from the Club, or who left: what happens there isn't
/// theirs to see. One that waits on those who run the Club is for its managers and every Admin instead, and one that waits
/// on those who run a Social is for its Club's managers and the Social managers given it, whether or not they hold a
/// Player there.
/// </summary>
/// <param name="PlayerIds">The Players it concerns; none for one to those who run the Club, or the Social.</param>
/// <param name="ClubId">The Club it happened in.</param>
/// <param name="RaisedBy">The User whose action raised it, who is never told: they know already.</param>
/// <param name="Managers">It's for the Club's managers and every Admin.</param>
/// <param name="SocialId">It's for those who run this Social of the Club's.</param>
public sealed record NotificationAudience(
    IReadOnlyList<Guid> PlayerIds, Guid ClubId, Guid? RaisedBy, bool Managers = false, Guid? SocialId = null, Guid? LeagueId = null, Guid? UserId = null)
{
    /// <summary>There's nobody it could be for.</summary>
    public bool IsEmpty => PlayerIds.Count == 0 && !Managers && SocialId is null && LeagueId is null && UserId is null;

    /// <summary>The Club's managers and every Admin, but the one who raised it.</summary>
    public static NotificationAudience ManagersOf(Guid clubId, Guid? raisedBy) => new([], clubId, raisedBy, Managers: true);

    /// <summary>Those who run the Social, but the one who raised it.</summary>
    public static NotificationAudience RunnersOf(Guid socialId, Guid clubId, Guid? raisedBy) => new([], clubId, raisedBy, SocialId: socialId);

    /// <summary>Those who run the League, but the one who raised it.</summary>
    public static NotificationAudience LeagueRunnersOf(Guid leagueId, Guid clubId, Guid? raisedBy) => new([], clubId, raisedBy, LeagueId: leagueId);

    /// <summary>One User, who needn't be in the Club: they asked to be, and the answer was no.</summary>
    public static NotificationAudience Asker(Guid userId, Guid clubId, Guid? raisedBy) => new([], clubId, raisedBy, UserId: userId);

    /// <summary>The Users holding these Players while they're in the Club, but the one who raised it.</summary>
    public static NotificationAudience HoldersOf(IEnumerable<Guid> playerIds, Guid clubId, Guid? raisedBy) =>
        new([.. playerIds.Distinct()], clubId, raisedBy);
}
