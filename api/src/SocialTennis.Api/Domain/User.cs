namespace SocialTennis.Api.Domain;

/// <summary>
/// The authentication identity — owns login/session (see CONTEXT.md). A User
/// doesn't need a Player profile.
/// </summary>
public class User
{
    public Guid Id { get; set; }

    /// <summary>Normalized (trimmed, lower-case) email; unique.</summary>
    public required string Email { get; set; }

    public DateTimeOffset CreatedAt { get; set; }

    /// <summary>
    /// When they last redeemed a sign-in link, which retention counts from
    /// (ADR-0024). Null until they do: for a User a Manager added, and
    /// for one who last signed in before this was recorded.
    /// </summary>
    public DateTimeOffset? LastSignedInAt { get; set; }

    /// <summary>
    /// Roles granted to this User everywhere. Addresses in Auth:AdminEmails are
    /// Admins on top of whatever is stored here. Roles in a Club are
    /// <see cref="ClubRole"/>s.
    /// </summary>
    public UserRoles Roles { get; set; }

    /// <summary>
    /// The User turned their notifications off (ADR-0040): nothing is sent to them, on any channel. Off is
    /// what's stored, so every User, those from before it included, has them on until they say otherwise. Sign-in
    /// links aren't notifications, and still come.
    /// </summary>
    public bool NotificationsOff { get; set; }

    /// <summary>
    /// The groups of notifications the User turned off on their own, which count while <see cref="NotificationsOff"/>
    /// doesn't turn off everything. Stored as "off" for the same reason, so a group added later is on for everyone.
    /// </summary>
    public NotificationGroups NotificationGroupsOff { get; set; }

    /// <summary>
    /// External OAuth/OIDC identities (ADR-0004). Empty in v1 — the table
    /// exists so adding a provider later is additive, not a restructuring.
    /// </summary>
    public List<ExternalLogin> ExternalLogins { get; set; } = [];
}
