using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>A court a Social or a week picks (#352), from its Club's: "Court 6 · Astro · Lights".</summary>
/// <param name="Number">Its number at the Club.</param>
/// <param name="Lights">Whether it has lights installed. Shown only.</param>
/// <param name="Closed">
/// Disabled: for a Social, now, so its weeks still to start play without it until it's enabled again; for a week, before
/// the week started, so the week plays without it.
/// </param>
public record SocialCourt(Guid Id, int Number, CourtSurface Surface, bool Lights, bool Closed)
{
    /// <summary>These courts, in this order, closed as <paramref name="closed"/> says: an id that isn't a court of the Club's is left out.</summary>
    internal static IReadOnlyList<SocialCourt> Of(
        IEnumerable<Guid> ids, IReadOnlyDictionary<Guid, Court> courts, Func<Court, bool> closed) =>
        [.. ids.Where(courts.ContainsKey).Select(id => courts[id]).Select(c => new SocialCourt(c.Id, c.Number, c.Surface, c.Lights, closed(c)))];

    /// <summary>A Social's usual courts, each closed while it's disabled.</summary>
    internal static IReadOnlyList<SocialCourt> OfSocial(Social social, IReadOnlyDictionary<Guid, Court> courts) =>
        Of(social.CourtIds, courts, c => c.DisabledAt is not null);

    /// <summary>A week's courts, as it picks them, each closed if the week plays without it.</summary>
    internal static IReadOnlyList<SocialCourt> OfWeek(SocialWeek week, IReadOnlyDictionary<Guid, Court> courts) =>
        Of(week.Settings.Courts.Ids, courts, c => week.Closed.Contains(c.Id));
}
