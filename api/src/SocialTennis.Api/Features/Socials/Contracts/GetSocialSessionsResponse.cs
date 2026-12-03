using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>The envelope for <see cref="GetSocialSessions"/> (ADR-0012): one page of a Social's weeks, to come or past.</summary>
public record GetSocialSessionsResponse(IReadOnlyList<SocialSessionSummary> Sessions, PageInfo Page);
