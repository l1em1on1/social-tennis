namespace SocialTennis.Api.Domain;

/// <summary>
/// A Club's Past results, as an Admin uploaded them from the Club's spreadsheet (see CONTEXT.md): the rows read, and
/// the rows refused. It's a preview until the Admin saves it, and then the Club's, replacing the one saved before.
/// Nothing is made from it but Ratings: the nightly run counts a saved one's rows (<c>WorkOutRatingsJob</c>).
/// </summary>
/// <remarks>
/// A Club has at most one of each, saved and not: a new upload replaces the preview before it. Removing one deletes it
/// with its rows, and the next nightly run no longer counts them.
/// </remarks>
public class PastResultsUpload
{
    public Guid Id { get; set; }

    public Guid ClubId { get; set; }

    public Club Club { get; set; } = null!;

    public DateTimeOffset UploadedAt { get; set; }

    /// <summary>When the Admin saved it, so the nightly run counts it; none while it's a preview.</summary>
    public DateTimeOffset? SavedAt { get; set; }

    public List<PastResult> Results { get; set; } = [];

    public List<PastResultRefusal> Refusals { get; set; } = [];
}
