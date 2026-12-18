namespace SocialTennis.Api.Features.PastResults.Contracts;

/// <summary>Whose a shared name is: its results count for this Player.</summary>
public record PastResultNamePick(string Name, Guid PlayerId);
