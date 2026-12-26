namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>MarkedBy is "Former player" once their account is deleted.</summary>
public record LadderTieMark(Guid TeamId, string? MarkedBy, DateTimeOffset MarkedAt);
