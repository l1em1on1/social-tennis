namespace SocialTennis.Api.Features.Leagues.Contracts;

/// <summary>
/// Side 1 has the Team higher on the ladder. The partners are in Foursomes only, where a Side is two Teams of one.
/// StartTime is in the Club's time zone, and null for a Game arranged before start times came in. Regulars are from the
/// record kept with the Score, so a Game played before a partner swap keeps its pair.
/// </summary>
public record LadderGame(
    Guid Id,
    Guid FirstTeamId,
    Guid SecondTeamId,
    LadderGameScore? Score,
    bool NotPlayed,
    Guid? FirstPartnerTeamId = null,
    Guid? SecondPartnerTeamId = null,
    DateOnly? Date = null,
    TimeOnly? StartTime = null,
    string? Court = null,
    IReadOnlyList<IReadOnlyList<string>>? Regulars = null);
