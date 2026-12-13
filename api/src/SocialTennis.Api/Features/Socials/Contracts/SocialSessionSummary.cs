using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>One week of a Social, in a list.</summary>
/// <param name="Date">The week's date, in the Club's time zone (ADR-0016); its times are there too.</param>
/// <param name="RiverStart">How round 1 is drawn, for up and down the river; null for the other formats.</param>
/// <param name="RoundMinutes">Its round: the Social's, or for a week that had started, the one it had then.</param>
/// <param name="KeepScores">Whether its games take scores: the same.</param>
/// <param name="Note">The manager's note for that week.</param>
/// <param name="Courts">The courts it plays on, the top court first, with their closures on its date for those who run it.</param>
/// <param name="Changed">Its settings aren't the Social's as they are now: changed for that week, or kept from before the Social changed.</param>
public record SocialSessionSummary(
    DateOnly Date,
    TimeOnly StartTime,
    TimeOnly EndTime,
    IReadOnlyList<SocialCourt> Courts,
    SocialFormat Format,
    RiverStart? RiverStart,
    SocialSingles Singles,
    int RoundMinutes,
    bool KeepScores,
    string? Note,
    SocialSessionStatus Status,
    bool Changed)
{
    /// <param name="courts">The Club's courts by id, with their closures.</param>
    /// <param name="runs">Whether the caller runs the Social.</param>
    internal static SocialSessionSummary Of(SocialWeek week, IReadOnlyDictionary<Guid, Court> courts, bool runs) =>
        new(
            week.Date,
            week.Settings.StartTime,
            week.Settings.EndTime,
            SocialCourt.OfWeek(week, courts, runs),
            week.Settings.Format,
            week.Settings.RiverStart,
            week.Settings.Singles,
            week.RoundMinutes,
            week.KeepScores,
            week.Note,
            week.Status,
            week.Changed);
}
