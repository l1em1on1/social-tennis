namespace SocialTennis.Api.Features.Clubs.Contracts;

/// <summary>Each one's Team keeps its place until a manager withdraws it or swaps in a new partner.</summary>
public record LeagueWithPlayersGone(Guid Id, string Name, IReadOnlyList<string> Players);
