using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// The courts the Club's other Socials have at the same time as a Social, or one of its weeks: a heads-up for those
/// who run it, beside each court they pick, that never stops a pick (ADR-0045). Every court the others have comes,
/// picked or not, so the page follows its picks before they're saved. A Social that has ended doesn't count, nor a
/// week cancelled.
/// </summary>
internal static class CourtClashes
{
    /// <summary>For a Social's usual courts: the usual courts of the others on its weekday, whose usual times meet its own.</summary>
    /// <param name="courts">The Club's courts by id: a pick that isn't one of them is left out.</param>
    public static async Task<IReadOnlyList<SocialCourtClash>> OfSocialAsync(
        TennisDbContext db, Social social, IReadOnlyDictionary<Guid, Court> courts, CancellationToken cancellationToken)
    {
        var others = await OthersAsync(db, social, cancellationToken);
        return
        [
            .. others
                .Where(other => Meet((social.StartTime, social.EndTime), (other.StartTime, other.EndTime)))
                .SelectMany(other => Of(other, other.CourtIds.Where(courts.ContainsKey))),
        ];
    }

    /// <summary>
    /// For a week's courts: what the others have on its date, at times that meet the week's. Each other's week has its
    /// own courts and times where it set them, its Social's otherwise.
    /// </summary>
    /// <param name="courts">The Club's courts by id.</param>
    public static async Task<IReadOnlyList<SocialCourtClash>> OfWeekAsync(
        TennisDbContext db,
        Social social,
        SocialWeek week,
        IReadOnlyDictionary<Guid, Court> courts,
        DateTimeOffset now,
        CancellationToken cancellationToken)
    {
        var others = await OthersAsync(db, social, cancellationToken);
        List<Guid> ids = [.. others.Select(other => other.Id)];
        var rows = (await db.SocialSessions.AsNoTracking().Where(r => ids.Contains(r.SocialId)).ToListAsync(cancellationToken))
            .ToLookup(r => r.SocialId);

        IEnumerable<SocialCourtClash> OnTheDate(Social other)
        {
            var theirs = new SocialWeeks(other, rows[other.Id], social.Club.TimeZone, courts).Week(week.Date, now);
            return theirs is { Status: not SocialSessionStatus.Cancelled } && Meet(TimesOf(week), TimesOf(theirs))
                ? Of(other, theirs.Courts)
                : [];
        }

        return [.. others.SelectMany(OnTheDate)];
    }

    /// <summary>The Club's other Socials still running on this one's weekday, untracked: the earliest first, then by name.</summary>
    private static Task<List<Social>> OthersAsync(TennisDbContext db, Social social, CancellationToken cancellationToken) =>
        db.Socials.AsNoTracking()
            .Where(s => s.ClubId == social.ClubId && s.Id != social.Id && s.Weekday == social.Weekday && s.EndedAt == null)
            .OrderBy(s => s.StartTime)
            .ThenBy(s => s.Name)
            .ThenBy(s => s.Id)
            .ToListAsync(cancellationToken);

    /// <summary>Whether two times of one day meet: each starts before the other ends, so back to back don't.</summary>
    private static bool Meet((TimeOnly Start, TimeOnly End) one, (TimeOnly Start, TimeOnly End) other) =>
        one.Start < other.End && other.Start < one.End;

    private static (TimeOnly Start, TimeOnly End) TimesOf(SocialWeek week) => (week.Settings.StartTime, week.Settings.EndTime);

    private static IEnumerable<SocialCourtClash> Of(Social other, IEnumerable<Guid> courtIds) =>
        courtIds.Select(courtId => new SocialCourtClash(courtId, other.Name));
}
