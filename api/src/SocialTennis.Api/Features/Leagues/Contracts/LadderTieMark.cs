namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>The Players' answer to a tie: who goes up, or down.</summary>
/// <param name="TeamId">The one who moves.</param>
/// <param name="MarkedBy">
/// The Player who said so: "Former player" once their account is deleted, and null only if the Player row itself goes.
/// </param>
public record LadderTieMark(Guid TeamId, string? MarkedBy, DateTimeOffset MarkedAt);
