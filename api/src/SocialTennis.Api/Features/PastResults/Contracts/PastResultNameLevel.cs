namespace SocialTennis.Api.Features.PastResults.Contracts;

/// <summary>A new name's Level, 1 to 5, which its unclaimed Player's Rating starts from.</summary>
public record PastResultNameLevel(string Name, int Level);
