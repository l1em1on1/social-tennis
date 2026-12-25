namespace SocialTennis.Api.Domain;

/// <summary>
/// What a User may turn off on its own, below their main switch (ADR-0040): each kind of Notification is in one group.
/// Stored as a number, so a value keeps its meaning for good. A group is added with its first kind, so Profiles never
/// offers a switch for nothing.
/// </summary>
[Flags]
public enum NotificationGroups
{
    None = 0,

    /// <summary>League Games: their Dates, Scores and Substitutes.</summary>
    Games = 1,

    /// <summary>Socials: invitations to them.</summary>
    Socials = 2,

    /// <summary>For those who run a Club, or a League or Social in it: who's waiting for their answer, and who asks to join or withdraw from a League, and a week short of players. Its switch is theirs alone.</summary>
    Managing = 4,

    /// <summary>Clubs and Leagues: a request to join one answered, a League starting, and its new Stages.</summary>
    Leagues = 8,
}
