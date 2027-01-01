namespace SocialTennis.Api.Domain;

public class User
{
    public Guid Id { get; set; }

    /// <summary>Normalized: trimmed and lower-case.</summary>
    public required string Email { get; set; }

    public DateTimeOffset CreatedAt { get; set; }

    /// <summary>
    /// Retention counts from here (ADR-0024). Null until they first sign in, as for a User a Manager added, and for one
    /// who last signed in before this was recorded.
    /// </summary>
    public DateTimeOffset? LastSignedInAt { get; set; }

    /// <summary>
    /// Everywhere. Addresses in Auth:AdminEmails are Admins on top of these. Roles in a Club are
    /// <see cref="ClubRole"/>s.
    /// </summary>
    public UserRoles Roles { get; set; }

    /// <summary>
    /// Stored as "off", so every User has them on until they say otherwise. Sign-in links aren't notifications, and
    /// still come.
    /// </summary>
    public bool NotificationsOff { get; set; }

    /// <summary>
    /// Stored as "off", so a group added later is on for everyone. <see cref="NotificationsOff"/> turns off everything
    /// whatever these say.
    /// </summary>
    public NotificationGroups NotificationGroupsOff { get; set; }

    /// <summary>Of what they change as a manager, when it's news for a Player of theirs. Never of what they do as one.</summary>
    public bool ToldOfOwnChanges { get; set; }

    /// <summary>Empty in v1 (ADR-0004): the table exists so adding a provider later is additive.</summary>
    public List<ExternalLogin> ExternalLogins { get; set; } = [];
}
