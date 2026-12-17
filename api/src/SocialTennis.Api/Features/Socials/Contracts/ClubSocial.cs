using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>One of a Club's Socials, in its list: what it is, who it's for, and its next week.</summary>
/// <param name="StartTime">A time of day in the Club's time zone (ADR-0016), as is <paramref name="EndTime"/>.</param>
/// <param name="Courts">Its usual courts, the top court first. They carry no closure: they have no date.</param>
/// <param name="RiverStart">How round 1 is drawn, for up and down the river; null for the other formats.</param>
/// <param name="MinLevel">Who it's for: the Level range, both ends or neither.</param>
/// <param name="Gender">Who it's for: one gender, or null for anyone.</param>
/// <param name="InvitationOnly">Only those its managers invite see it and reply, whatever its limits.</param>
/// <param name="EndedAt">When its manager ended it; null while it runs.</param>
/// <param name="NextSession">The week being played, or the next to be: null once it has ended.</param>
/// <param name="CanManage">The caller runs it.</param>
public record ClubSocial(
    Guid Id,
    string Name,
    Weekday Weekday,
    TimeOnly StartTime,
    TimeOnly EndTime,
    IReadOnlyList<SocialCourt> Courts,
    SocialFormat Format,
    RiverStart? RiverStart,
    SocialSingles Singles,
    int? MinLevel,
    int? MaxLevel,
    PlayerGender? Gender,
    bool InvitationOnly,
    bool KeepScores,
    DateTimeOffset? EndedAt,
    SocialSessionSummary? NextSession,
    bool CanManage);
