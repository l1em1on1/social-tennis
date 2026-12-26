namespace SocialTennis.Api.Features.Socials.Contracts;

public record MemberClubSocials(Guid Id, string Name, IReadOnlyList<MemberSocial> Socials);
