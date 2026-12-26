namespace SocialTennis.Api.Features.Auth.Contracts;

/// <summary>
/// The same shape whether or not an email went, so it says nothing about the address. RequestKey is for the browser
/// that asked to keep: the emailed code works only with it.
/// </summary>
public record MagicLinkResponse(string RequestKey, DateTimeOffset ExpiresAt);
