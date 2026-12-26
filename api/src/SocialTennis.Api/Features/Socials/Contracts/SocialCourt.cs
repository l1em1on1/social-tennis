using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>Closure only for a week, and for those who run it: of several, the one that ends last.</summary>
public record SocialCourt(Guid Id, int Number, CourtSurface Surface, bool Lights, SocialCourtClosure? Closure)
{
    /// <summary>An id that isn't a court of the Club's is left out.</summary>
    private static IReadOnlyList<SocialCourt> Of(
        IEnumerable<Guid> ids, IReadOnlyDictionary<Guid, Court> courts, Func<Court, SocialCourtClosure?> closure) =>
        [.. ids.Where(courts.ContainsKey).Select(id => courts[id]).Select(c => new SocialCourt(c.Id, c.Number, c.Surface, c.Lights, closure(c)))];

    internal static IReadOnlyList<SocialCourt> OfSocial(Social social, IReadOnlyDictionary<Guid, Court> courts) =>
        Of(social.CourtIds, courts, _ => null);

    internal static IReadOnlyList<SocialCourt> OfWeek(SocialWeek week, IReadOnlyDictionary<Guid, Court> courts, bool runs) =>
        Of(week.Courts, courts, c => runs ? ClosureOn(c, week.Date) : null);

    private static SocialCourtClosure? ClosureOn(Court court, DateOnly date) =>
        CourtClosure.On(court.Closures, date) is { } closure ? new SocialCourtClosure(closure.FirstDay, closure.LastDay) : null;
}
