using SocialTennis.Api.Contracts;

namespace SocialTennis.Api.Features.Clubs.Contracts;

/// <summary>
/// List endpoints never return a bare array (ADR-0010): list-level facts can then be added without breaking the wire.
/// </summary>
public record GetClubsResponse(IReadOnlyList<ClubSummary> Clubs, PageInfo Page);
