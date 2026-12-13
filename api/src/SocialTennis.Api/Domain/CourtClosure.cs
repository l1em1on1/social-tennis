namespace SocialTennis.Api.Domain;

/// <summary>
/// A time a court is closed (works, repairs), as whole days in its Club's time zone (ADR-0016): from its first day,
/// until its last, or until further notice. A court gone for good has one with no last day.
/// </summary>
/// <remarks>
/// Information for the Club's Socials' managers only (ADR-0045): it changes no week, draw or pick. A week plays on the
/// courts it picks, and its managers see which are closed on its date.
/// </remarks>
public class CourtClosure
{
    public Guid Id { get; set; }

    public Guid CourtId { get; set; }

    public DateOnly FirstDay { get; set; }

    /// <summary>Its last day, on or after its first; none until further notice.</summary>
    public DateOnly? LastDay { get; set; }

    /// <summary>Whether the court is closed on this day.</summary>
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
