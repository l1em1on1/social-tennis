namespace SocialTennis.Api.Features.PastResults.Contracts;

/// <summary>The Ratings are null until the first run after saving.</summary>
public record UnclaimedPlayer(Guid PlayerId, string Name, int? Level, int? DoublesRating, int? SinglesRating);
