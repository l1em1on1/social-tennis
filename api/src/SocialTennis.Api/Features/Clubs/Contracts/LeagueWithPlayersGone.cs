namespace SocialTennis.Api.Features.Clubs.Contracts;

/// <summary>A League under way where Players no longer in its Club hold a place on the ladder, as its managers see it.</summary>
/// <param name="Players">Their names, A to Z. Each one's Team keeps its place until a manager withdraws it or swaps in a new partner.</param>
public record LeagueWithPlayersGone(Guid Id, string Name, IReadOnlyList<string> Players);
