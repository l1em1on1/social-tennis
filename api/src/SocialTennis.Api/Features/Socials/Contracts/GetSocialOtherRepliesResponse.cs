using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>NoReply is empty unless the week is open or under way: before then nobody could, and after it who's a member has moved on.</summary>
public record GetSocialOtherRepliesResponse(IReadOnlyList<NamedPlayer> Outs, IReadOnlyList<NamedPlayer> NoReply);
