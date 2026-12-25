using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>One week of a Social, on its own, with its list and the caller's replies.</summary>
/// <param name="Date">The week's date, in the Club's time zone (ADR-0016); its times are there too.</param>
/// <param name="Courts">
/// The courts it picks, the Social's or its own, the top court first. It plays on them, closed or not, in
/// this order: the first is the draw's court 1. The draw's games and the caller's rounds carry each court's number.
/// </param>
/// <param name="CourtClashes">
/// On the week's own read, to those who run the Social: each court the Club's other Socials, still running, have on
/// its date at times that meet the week's (each starts before the other ends), for a heads-up beside any its
/// managers pick. Each has its week's own courts and times where it set them, its usual ones otherwise, and a week
/// cancelled has none. None to a member, and none on the Socials tab, which picks no courts.
/// </param>
/// <param name="RiverStart">How round 1 is drawn, for up and down the river; null for the other formats.</param>
/// <param name="RoundMinutes">Its round: the Social's, or for a week that had started, the one it had then.</param>
/// <param name="KeepScores">Whether its games take scores: the same.</param>
/// <param name="Changed">Its settings aren't the Social's as they are now.</param>
/// <param name="CanManage">
/// The caller runs the Social, so may change, cancel or open this week until it starts, and change its list while
/// it's open and on the night, until it ends; and the list gives them each name's Level, gender and Rating.
/// </param>
/// <param name="CalledLately">
/// To those who run it: they called for players in the last few hours, so can't again yet. False to a member.
/// </param>
/// <param name="List">Its list, by name, guests included: kept when the week is cancelled.</param>
/// <param name="Draw">
/// Its draw, once its manager has made it: null until then. Here rather than on a route of its own, since the
/// draw is read against the list (who holds each place, who's in or out since), and the pages that show it read the week.
/// </param>
/// <param name="YourPlayers">
/// The caller's Players in the Social's Club, each with their reply, whether they may reply, and their rounds in the draw.
/// </param>
public record GetSocialSessionResponse(
    Guid SocialId,
    string SocialName,
    Guid ClubId,
    DateOnly Date,
    TimeOnly StartTime,
    TimeOnly EndTime,
    IReadOnlyList<SocialCourt> Courts,
    IReadOnlyList<SocialCourtClash> CourtClashes,
    SocialFormat Format,
    RiverStart? RiverStart,
    SocialSingles Singles,
    int RoundMinutes,
    bool KeepScores,
    string? Note,
    SocialSessionStatus Status,
    bool Changed,
    bool CanManage,
    bool CalledLately,
    SocialSessionList List,
    SocialSessionDraw? Draw,
    IReadOnlyList<SocialSessionPlayer> YourPlayers);
