namespace SocialTennis.Api.Domain;

/// <summary>Information for those who run the Club's Socials: it changes no week, draw or pick.</summary>
public class CourtClosure
{
    public Guid Id { get; set; }

    public Guid CourtId { get; set; }

    public DateOnly FirstDay { get; set; }

    /// <summary>Null until further notice.</summary>
    public DateOnly? LastDay { get; set; }

    public bool Covers(DateOnly day) => FirstDay <= day && (LastDay is null || day <= LastDay);

    /// <summary>
    /// The closure a court is in on a day, of its closures: the one that ends last, and of those the one that began
    /// first, so a week names the same one every time. The web's week form picks the same (<c>closureOn</c>).
    /// </summary>
    public static CourtClosure? On(IEnumerable<CourtClosure> closures, DateOnly day) =>
        closures
            .Where(c => c.Covers(day))
            .OrderByDescending(c => c.LastDay ?? DateOnly.MaxValue)
            .ThenBy(c => c.FirstDay)
            .FirstOrDefault();
}
