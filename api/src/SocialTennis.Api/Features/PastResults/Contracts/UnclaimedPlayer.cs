namespace SocialTennis.Api.Features.PastResults.Contracts;

/// <summary>WorkedOutRating is null until the first run after saving.</summary>
public record UnclaimedPlayer(Guid PlayerId, string Name, int? Level, int? WorkedOutRating);
