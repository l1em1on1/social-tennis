namespace SocialTennis.Api.Domain;

public enum ClubMembershipStatus
{
    /// <summary>The Player asked to join; a Manager hasn't approved yet.</summary>
    Pending = 0,

    /// <summary>A member: approved by a Manager, or invited by email beforehand.</summary>
    Active = 1,

    /// <summary>
    /// An unclaimed Player, held by no User, made for a name in the Club's saved Past results that matched no member: in
    /// the Club only for its Ratings, and seen only by its managers, until one of them gives it to someone by email.
    /// </summary>
    Unclaimed = 2,
}
