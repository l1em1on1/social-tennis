namespace SocialTennis.Api.Features.PastResults.Contracts;

/// <summary>A name in an upload that two or more of the Club's Players have, for the Admin to pick whose it is.</summary>
/// <param name="Name">The name, spaces collapsed.</param>
public record SharedPastResultName(string Name, IReadOnlyList<PastResultNamePlayer> Players);
