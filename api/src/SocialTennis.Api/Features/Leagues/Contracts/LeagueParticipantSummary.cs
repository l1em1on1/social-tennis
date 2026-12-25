using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>A Player in a League, as a Manager sees them.</summary>
/// <param name="Email">The email of the User holding the Player; none for a Former player, whose User was deleted.</param>
/// <param name="Rating">Their Rating in the League's Club: once they've left it, the start for no Level (`RatingFormula.StartOf`).</param>
/// <param name="JoinedAt">
/// The request time for an approved request, the add time for a Manager's add.
/// Breaks ties in the proposed starting ladder.
/// </param>
/// <param name="Gender">Shown when the Manager pairs Players for mixed doubles.</param>
/// <param name="TeamId">
/// Their Team: always one in singles; in doubles, none until they are paired;
/// in Foursomes, a Team of one, never a pair.
/// </param>
public record LeagueParticipantSummary(
    Guid PlayerId,
    string Name,
    string? Email,
    int Rating,
    DateTimeOffset JoinedAt,
    PlayerGender? Gender,
    Guid? TeamId);
