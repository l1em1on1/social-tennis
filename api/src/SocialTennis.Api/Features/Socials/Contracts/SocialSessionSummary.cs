using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>
/// Times are in the Club's time zone (ADR-0016). RoundMinutes and KeepScores are the ones the week started with, once
/// it has.
/// </summary>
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
