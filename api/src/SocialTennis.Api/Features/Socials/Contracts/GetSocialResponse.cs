using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>One Social and its settings: what its members see, and its manager changes.</summary>
/// <param name="StartTime">A time of day in the Club's time zone (ADR-0016), as is <paramref name="EndTime"/>.</param>
/// <param name="Courts">Its usual courts, the top court first: the draw's court 1.</param>
/// <param name="CourtClashes">
/// To those who run it: each usual court of the Club's other Socials on its weekday, still running, whose usual times
/// meet its own (each starts before the other ends), for a heads-up beside any its managers pick. None to a member.
/// </param>
/// <param name="RiverStart">How round 1 is drawn, for up and down the river; null for the other formats.</param>
/// <param name="MinLevel">Who it's for: the Level range, both ends or neither.</param>
/// <param name="Gender">Who it's for: one gender, or null for anyone.</param>
/// <param name="InvitationOnly">Only those its managers invite see it and reply, whatever its limits.</param>
/// <param name="RatingWeight">
/// How much its games count toward Rating. Its managers set it while it keeps scores, and it's kept while it doesn't.
/// </param>
/// <param name="DrawsUseSocialRating">
/// Its draws go by its own rating, for whoever has enough games there. Its managers set it while it keeps scores, and it's
/// kept while it doesn't.
/// </param>
/// <param name="FirstDate">Its first week.</param>
/// <param name="EndedAt">When its manager ended it; null while it runs.</param>
/// <param name="NextSession">The week being played, or the next to be: null once it has ended.</param>
/// <param name="Managers">The Social managers who run it, first given first. Its Club's managers run it too, and aren't listed.</param>
/// <param name="YourRatings">
/// The caller's Players' ratings in this Social, for each with a game here: none while it keeps no scores.
/// </param>
/// <param name="NotificationsOn">
/// Whether the caller is told when a week of it opens for replies, or needs players, as far as this Social's own switch goes; null for one
/// with no Player in its Club, who never is.
/// </param>
/// <param name="CanManage">The caller runs it: changes it, its weeks, and ends it, and gives it to a Social manager.</param>
/// <param name="RunsClub">
/// The caller runs its Club: sees its managers' emails, and takes it from anyone. Its own managers take it from the
/// others, not themselves.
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
    bool RunsClub);
