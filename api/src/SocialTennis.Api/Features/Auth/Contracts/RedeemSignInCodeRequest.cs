namespace SocialTennis.Api.Features.Auth.Contracts;

/// <summary>Unvalidated, as <see cref="RedeemMagicLinkRequest"/> is: whatever is wrong with it, the answer is the same 401.</summary>
/// <param name="RequestKeys">
/// What asking for the email returned (<see cref="MagicLinkResponse"/>), each time this browser asked lately. The last
/// may be for an email that never went, the address having its quota of links, so the code may answer an earlier one.
/// </param>
/// <param name="Code">The code as typed from the email.</param>
public record RedeemSignInCodeRequest(IReadOnlyList<string> RequestKeys, string Code);
