namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>A Club one of the User's Players is in, and every Social of it, as the Club's list gives them.</summary>
public record MemberClubSocials(Guid Id, string Name, IReadOnlyList<MemberSocial> Socials);
