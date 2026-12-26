namespace SocialTennis.Api.Features.Clubs.Contracts;

public record PendingClubMember(Guid PlayerId, string Name, string Email);
