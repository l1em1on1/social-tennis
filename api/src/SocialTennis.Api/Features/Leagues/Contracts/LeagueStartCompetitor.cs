namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>A Competitor on the proposed starting ladder: a Team, with its Players.</summary>
/// <param name="Rating">The average of its Players' Ratings in the League's Club, which the proposal is ordered by.</param>
/// <param name="JoinedAt">Its earliest Player's join time, which breaks ties in Rating.</param>
public record LeagueStartCompetitor(Guid TeamId, IReadOnlyList<LeagueStartPlayer> Players, double Rating, DateTimeOffset JoinedAt);
