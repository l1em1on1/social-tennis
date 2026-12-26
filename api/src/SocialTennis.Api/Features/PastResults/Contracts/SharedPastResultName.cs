namespace SocialTennis.Api.Features.PastResults.Contracts;

public record SharedPastResultName(string Name, IReadOnlyList<PastResultNamePlayer> Players);
