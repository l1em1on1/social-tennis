namespace SocialTennis.Api.Features.Auth.Contracts;

/// <summary>
/// Unvalidated, as <see cref="RedeemMagicLinkRequest"/> is: the answer is the same 401. RequestKeys are from each time
/// this browser asked lately: the last may be for an email that never went, the address having its quota of links.
/// </summary>
public record RedeemSignInCodeRequest(IReadOnlyList<string> RequestKeys, string Code);
