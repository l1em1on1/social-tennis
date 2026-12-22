namespace SocialTennis.Api.Features.Auth.Contracts;

/// <summary>The same shape whether or not an email went, so it says nothing about the address.</summary>
/// <param name="RequestKey">For the browser that asked to keep: the emailed code works only with it.</param>
/// <param name="ExpiresAt">When the link and the code stop working.</param>
public record MagicLinkResponse(string RequestKey, DateTimeOffset ExpiresAt);
