using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>Email only for a manager of the Club (ADR-0024). Gender is for the mixed doubles warning.</summary>
public record AddablePlayer(Guid PlayerId, string Name, string? Email, PlayerGender? Gender = null);
