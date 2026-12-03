using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>One week of a Social, on its own (#15). Replies and the list join it later.</summary>
/// <param name="Date">The week's date, in the Club's time zone (ADR-0016); its times are there too.</param>
/// <param name="RiverStart">How round 1 is drawn, for up and down the river; null for the other formats.</param>
/// <param name="RoundMinutes">Its round: the Social's, or for a week that had started, the one it had then.</param>
/// <param name="KeepScores">Whether its games take scores: the same.</param>
/// <param name="Changed">Its settings aren't the Social's as they are now.</param>
/// <param name="CanManage">The caller runs the Social, so may change, cancel or open this week until it starts.</param>
public record GetSocialSessionResponse(
    Guid SocialId,
    string SocialName,
    Guid ClubId,
    DateOnly Date,
    TimeOnly StartTime,
    TimeOnly EndTime,
    int Courts,
    SocialFormat Format,
    RiverStart? RiverStart,
    SocialSingles Singles,
    int RoundMinutes,
    bool KeepScores,
    string? Note,
    SocialSessionStatus Status,
    bool Changed,
    bool CanManage);
