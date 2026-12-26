namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>Rating is the average of its Players'. JoinedAt is its earliest Player's, which breaks ties.</summary>
public record LeagueStartCompetitor(Guid TeamId, IReadOnlyList<LeagueStartPlayer> Players, double Rating, DateTimeOffset JoinedAt);
