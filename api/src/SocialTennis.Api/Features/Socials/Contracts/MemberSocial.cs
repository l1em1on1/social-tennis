namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>A Social on the Socials tab: the Club's list's row, and its next week as the week's page gives it.</summary>
/// <param name="Week">Null once it has ended, or while it has no week to come.</param>
public record MemberSocial(ClubSocial Social, GetSocialSessionResponse? Week);
