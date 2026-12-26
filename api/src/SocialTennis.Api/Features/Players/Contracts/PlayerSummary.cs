using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Players.Contracts;

/// <summary>No Rating: that is shown to Managers only.</summary>
public record PlayerSummary(Guid Id, string Name, PlayerGender? Gender, IReadOnlyList<PlayerClub> Clubs);
