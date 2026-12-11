namespace SocialTennis.Api.Features.Clubs.Contracts;

/// <summary>A Player asking to join a Club, as its managers see them.</summary>
/// <param name="Email">The email of the User holding the Player.</param>
public record PendingClubMember(Guid PlayerId, string Name, string Email);
