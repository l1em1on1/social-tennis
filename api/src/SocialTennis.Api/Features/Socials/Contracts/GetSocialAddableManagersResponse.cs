using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>The envelope for <see cref="GetSocialAddableManagers"/> (ADR-0010).</summary>
public record GetSocialAddableManagersResponse(IReadOnlyList<SocialAddableManager> Managers, PageInfo Page);
