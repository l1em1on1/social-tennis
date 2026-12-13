using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>A court a Social or a week picks, from its Club's: "Court 6 · Astro · Lights".</summary>
/// <param name="Number">Its number at the Club.</param>
/// <param name="Lights">Whether it has lights installed. Shown only.</param>
/// <param name="Closure">
/// For a week, to those who run it: the closure it's in on the week's date, a heads-up that changes nothing about the
/// week (ADR-0045). Of several, the one that ends last. None for a member, and none for a Social's usual courts, which
/// have no date.
/// </param>
public record SocialCourt(Guid Id, int Number, CourtSurface Surface, bool Lights, SocialCourtClosure? Closure)
{
    /// <summary>These courts, in this order, with the closure <paramref name="closure"/> gives: an id that isn't a court of the Club's is left out.</summary>
    private static IReadOnlyList<SocialCourt> Of(
        IEnumerable<Guid> ids, IReadOnlyDictionary<Guid, Court> courts, Func<Court, SocialCourtClosure?> closure) =>
        [.. ids.Where(courts.ContainsKey).Select(id => courts[id]).Select(c => new SocialCourt(c.Id, c.Number, c.Surface, c.Lights, closure(c)))];

    /// <summary>A Social's usual courts.</summary>
    internal static IReadOnlyList<SocialCourt> OfSocial(Social social, IReadOnlyDictionary<Guid, Court> courts) =>
        Of(social.CourtIds, courts, _ => null);

    /// <summary>A week's courts, each with its closure on the week's date for those who run it.</summary>
    /// <param name="courts">The Club's courts by id, with their closures.</param>
    /// <param name="runs">Whether the caller runs the Social.</param>
    internal static IReadOnlyList<SocialCourt> OfWeek(SocialWeek week, IReadOnlyDictionary<Guid, Court> courts, bool runs) =>
        Of(week.Courts, courts, c => runs ? ClosureOn(c, week.Date) : null);

    private static SocialCourtClosure? ClosureOn(Court court, DateOnly date) =>
        court.Closures
            .Where(c => c.Covers(date))
            .OrderBy(c => c.LastDay ?? DateOnly.MaxValue)
            .Select(c => new SocialCourtClosure(c.FirstDay, c.LastDay))
            .LastOrDefault();
}
