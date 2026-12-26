namespace SocialTennis.Api.Features.Auth.Contracts;

/// <summary>
/// Manages is true for a League manager with no League yet, so Manage has Leagues for them. Socials are apart, in
/// ManagesSocials, and the web shows Manage for either.
/// </summary>
public record GetCurrentUserResponse(Guid UserId, string Email, bool Admin, bool Manages, bool ManagesClub, bool ManagesSocials);
