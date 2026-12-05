using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Clubs.Contracts;

/// <summary>One of a Club's courts (#352): "Court 6 · Astro · Lights".</summary>
/// <param name="Number">Its number at the Club, unique there.</param>
/// <param name="Lights">Whether it has lights installed. Shown only: nothing checks it against a session's time.</param>
/// <param name="Disabled">
/// A Manager disabled it while it can't be played on: it can't be picked, and Socials' weeks still to start play without
/// it. Weeks under way or played keep it.
/// </param>
public record ClubCourt(Guid Id, int Number, CourtSurface Surface, bool Lights, bool Disabled);
