using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Clubs.Contracts;

/// <summary>One of a Club's courts: "Court 6 · Astro · Lights".</summary>
/// <param name="Number">Its number at the Club, unique there.</param>
/// <param name="Lights">Whether it has lights installed. Shown only: nothing checks it against a session's time.</param>
/// <param name="Closures">
/// The times it's closed that aren't over, the soonest first: a heads-up for those who pick courts, which changes no
/// week (ADR-0045). None for a member, who isn't shown them.
/// </param>
public record ClubCourt(Guid Id, int Number, CourtSurface Surface, bool Lights, IReadOnlyList<ClubCourtClosure> Closures);
