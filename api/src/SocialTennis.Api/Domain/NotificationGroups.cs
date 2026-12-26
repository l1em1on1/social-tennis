namespace SocialTennis.Api.Domain;

/// <summary>
/// Below the User's main switch (ADR-0040). Stored as a number, so a value keeps its meaning for good. A group is added
/// with its first kind, so Profiles never offers a switch for nothing.
/// </summary>
[Flags]
public enum NotificationGroups
{
    None = 0,

    Games = 1,

    Socials = 2,

    /// <summary>For those who run a Club, or a League or Social in it: its switch is theirs alone.</summary>
    Managing = 4,

    Leagues = 8,
}
