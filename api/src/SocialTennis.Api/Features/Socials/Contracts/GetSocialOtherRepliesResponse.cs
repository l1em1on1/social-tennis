using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>
/// NoReply is those invited who haven't said, while the week is open or under way. Empty for a Social anyone can join,
/// where it would be most of the Club.
/// </summary>
public record GetSocialOtherRepliesResponse(IReadOnlyList<NamedPlayer> Outs, IReadOnlyList<NamedPlayer> NoReply);
