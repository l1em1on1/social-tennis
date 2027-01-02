namespace SocialTennis.Api.Domain;

/// <summary>
/// A name bound to an unclaimed Player stays bound once that Player is claimed, so their results go with them. It moves
/// to the member an unclaimed Player turns out to be.
/// </summary>
public class PastResultPlayer
{
    public Guid UploadId { get; set; }

    /// <summary>As it's matched (<see cref="PastResultNames.KeyOf"/>).</summary>
    public required string Name { get; set; }

    public Guid PlayerId { get; set; }
}
