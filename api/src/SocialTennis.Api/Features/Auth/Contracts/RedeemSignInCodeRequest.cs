namespace SocialTennis.Api.Features.Auth.Contracts;

/// <summary>Unvalidated, as <see cref="RedeemMagicLinkRequest"/> is: whatever is wrong with it, the answer is the same 401.</summary>
/// <param name="RequestKey">What asking for the email returned (<see cref="MagicLinkResponse"/>).</param>
/// <param name="Code">The code as typed from the email.</param>
public record RedeemSignInCodeRequest(string RequestKey, string Code);
