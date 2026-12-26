using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>
/// Times are in the Club's time zone (ADR-0016). Courts has the top court first, and no closures, having no date.
/// NextSession is null once an ended Social has no week still being played, or
/// while every week to come is cancelled.
/// </summary>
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
