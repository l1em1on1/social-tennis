using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>One Social and its settings (#15): what its members see, and its manager changes.</summary>
/// <param name="StartTime">A time of day in the Club's time zone (ADR-0016), as is <paramref name="EndTime"/>.</param>
/// <param name="Courts">
/// Its usual courts (#352), the top court first: the draw's court 1. One disabled stays among them, closed, and its weeks
/// still to start play without it until it's enabled again.
/// </param>
/// <param name="RiverStart">How round 1 is drawn, for up and down the river; null for the other formats.</param>
/// <param name="MinLevel">Who it's for: the Level range, both ends or neither.</param>
/// <param name="Gender">Who it's for: one gender, or null for anyone.</param>
/// <param name="FirstDate">Its first week.</param>
/// <param name="EndedAt">When its manager ended it; null while it runs.</param>
/// <param name="NextSession">The week being played, or the next to be: null once it has ended.</param>
/// <param name="Managers">The Social managers who run it, first given first. Its Club's managers run it too, and aren't listed.</param>
/// <param name="CanManage">The caller runs it: changes it, its weeks, and ends it, and gives it to a Social manager (#341).</param>
/// <param name="RunsClub">
/// The caller runs its Club: sees its managers' emails, and takes it from anyone. Its own managers take it from the
/// others, not themselves (#341).
/// </param>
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
    SocialFormat Format,
    RiverStart? RiverStart,
    SocialSingles Singles,
    int? MinLevel,
    int? MaxLevel,
    PlayerGender? Gender,
    bool KeepScores,
    DateOnly FirstDate,
    DateTimeOffset? EndedAt,
    SocialSessionSummary? NextSession,
    IReadOnlyList<SocialManagerSummary> Managers,
    bool CanManage,
    bool RunsClub);
