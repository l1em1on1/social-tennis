namespace SocialTennis.Api.Domain;

/// <summary>
/// One game of a Club's Past results, one set's games for each Side, with each Player's name as the Club typed it. A
/// name is matched to a Player when Ratings are worked out (<see cref="PastResultNames"/>): to the one saving bound it
/// to, or else by name, following the Club's members as they are that night.
/// </summary>
public class PastResult
{
    public Guid UploadId { get; set; }

    public PastResultSheet Sheet { get; set; }

    /// <summary>Its row on its sheet, counted as the spreadsheet does, from 1.</summary>
    public int Row { get; set; }

    public DateOnly PlayedOn { get; set; }

    /// <summary>The home Side's names: one for singles, two for doubles.</summary>
    public List<string> Home { get; set; } = [];

    public List<string> Away { get; set; } = [];

    public int HomeGames { get; set; }

    public int AwayGames { get; set; }
}
