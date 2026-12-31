using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>
/// NoReply is those who haven't said, while the week is open or under way: everyone invited to an invitation-only Social, and
/// the followers it's for of any other.
/// </summary>
public record GetSocialOtherRepliesResponse(IReadOnlyList<NamedPlayer> Outs, IReadOnlyList<NamedPlayer> NoReply);
