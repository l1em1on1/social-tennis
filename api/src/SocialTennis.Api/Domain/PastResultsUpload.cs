namespace SocialTennis.Api.Domain;

/// <summary>
/// A preview until the Admin saves it. Each destination has at most one of each: a new upload replaces the preview before it, and
/// saving replaces the one saved before.
/// </summary>
public class PastResultsUpload
{
    public Guid Id { get; set; }

    public Guid ClubId { get; set; }

    public Guid? SocialId { get; set; }

    public Club Club { get; set; } = null!;

    public DateTimeOffset UploadedAt { get; set; }

    /// <summary>Null while it's a preview: only saved uploads count towards ratings.</summary>
    public DateTimeOffset? SavedAt { get; set; }

    public List<PastResult> Results { get; set; } = [];

    public List<PastResultRefusal> Refusals { get; set; } = [];

    /// <summary>Empty on a preview.</summary>
    public List<PastResultPlayer> Players { get; set; } = [];
}
