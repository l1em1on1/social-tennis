namespace SocialTennis.Api.Domain;

/// <summary>
/// A name in a Club's saved Past results, bound to the Player it is when it was saved: the member an Admin picked from
/// those who share it, or the unclaimed Player saving made or kept for it. It stays bound once that Player is claimed,
/// so their results go with them. Any other name is matched by name each night (<see cref="PastResultNames"/>).
/// </summary>
public class PastResultPlayer
{
    public Guid UploadId { get; set; }

    /// <summary>The name as it's matched (<see cref="PastResultNames.KeyOf"/>).</summary>
    public required string Name { get; set; }

    public Guid PlayerId { get; set; }
}
