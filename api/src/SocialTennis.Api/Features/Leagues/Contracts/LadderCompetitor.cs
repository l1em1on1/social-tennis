namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>Withdrawn plays no more Games, and leaves the ladder at the close.</summary>
public record LadderCompetitor(Guid TeamId, int Position, IReadOnlyList<LadderPlayer> Players, bool Withdrawn = false);
