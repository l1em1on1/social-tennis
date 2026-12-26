namespace SocialTennis.Api.Domain;

public enum ClubMembershipStatus
{
    Pending = 0,

    Active = 1,

    /// <summary>
    /// Made for a name in the Club's saved Past results that matched no member. In the Club only for its Ratings, and
    /// seen only by its managers, until one gives it to someone by email.
    /// </summary>
    Unclaimed = 2,
}
