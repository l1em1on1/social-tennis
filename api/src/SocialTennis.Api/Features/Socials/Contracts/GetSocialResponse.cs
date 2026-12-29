using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>
/// Times are in the Club's time zone (ADR-0016). CourtClashes and YourRatings are empty for whoever they aren't for.
/// Managers leaves out the Club's managers, who run it too. NotificationsOn is null for a caller with no Player in the
/// Club, who is never told.
/// </summary>
public record GetSocialResponse(
    Guid Id,
    Guid ClubId,
    string ClubName,
    string Name,
    Weekday Weekday,
    TimeOnly StartTime,
    TimeOnly EndTime,
    int RoundMinutes,
    IReadOnlyList<SocialCourt> Courts,
    IReadOnlyList<SocialCourtClash> CourtClashes,
    SocialFormat Format,
    RiverStart? RiverStart,
    SocialSingles Singles,
    int? MinLevel,
    int? MaxLevel,
    PlayerGender? Gender,
    bool InvitationOnly,
    bool KeepScores,
    SocialRatingWeight RatingWeight,
    bool DrawsUseSocialRating,
    DateOnly FirstDate,
    DateTimeOffset? EndedAt,
    SocialSessionSummary? NextSession,
    IReadOnlyList<SocialManagerSummary> Managers,
    IReadOnlyList<YourSocialRating> YourRatings,
    bool? NotificationsOn,
    bool CanManage,
    bool RunsClub,
    bool HasPastResults);
