namespace SocialTennis.Api.Domain;

/// <summary>
/// The names are as the Club typed them, matched when Ratings are worked out (<see cref="PastResultNames"/>).
/// </summary>
public class PastResult
{
    public Guid UploadId { get; set; }

    public PastResultSheet Sheet { get; set; }

    /// <summary>As the spreadsheet counts it, from 1.</summary>
    public int Row { get; set; }

    public DateOnly PlayedOn { get; set; }

    public List<string> Home { get; set; } = [];

    public List<string> Away { get; set; } = [];

    public int HomeGames { get; set; }

    public int AwayGames { get; set; }
}
