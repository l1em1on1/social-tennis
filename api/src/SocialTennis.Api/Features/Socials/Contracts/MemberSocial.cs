namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>
/// A Social on the Socials tab: the Club's list's row, and its next week as the week's page gives it, whole but for its
/// court clashes, which only its court picks show: the one list element that nests a single-item response (the exception
/// ADR-0010 names).
/// </summary>
/// <param name="Week">Null once it has ended, or while it has no week to come.</param>
public record MemberSocial(ClubSocial Social, GetSocialSessionResponse? Week);
