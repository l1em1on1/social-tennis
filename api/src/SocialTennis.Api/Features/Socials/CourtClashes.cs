using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// The courts the Club's other Socials have at the same time as a Social, or one of its weeks: a heads-up for those
/// who run it, beside each court they pick, that never stops a pick. Every court the others have comes,
/// picked or not, so the page follows its picks before they're saved. A Social that has ended doesn't count, nor a
/// week cancelled. An invitation-only Social the caller doesn't see (<see cref="ManagerAccess.SeenSocials"/>) still
/// warns of its courts, as <see cref="Unnamed"/>.
/// </summary>
internal static class CourtClashes
{
    /// <summary>What a clash calls a Social the caller doesn't see: its name is only for those it's shown to.</summary>
    public const string Unnamed = "another social";

    private sealed record Other(Social Social, string Name);

    /// <summary>For a Social's usual courts: the usual courts of the others on its weekday, whose usual times meet its own.</summary>
    /// <param name="courts">The Club's courts by id: a pick that isn't one of them is left out.</param>
    public static async Task<IReadOnlyList<SocialCourtClash>> OfSocialAsync(
        TennisDbContext db,
        ManagerAccess access,
        ClaimsPrincipal user,
        Social social,
        IReadOnlyDictionary<Guid, Court> courts,
        CancellationToken cancellationToken)
    {
        var others = await OthersAsync(db, access, user, social, cancellationToken);
        return
        [
            .. others
                .Where(other => Meet((social.StartTime, social.EndTime), (other.Social.StartTime, other.Social.EndTime)))
                .SelectMany(other => Of(other, other.Social.CourtIds.Where(courts.ContainsKey))),
        ];
    }

    /// <summary>
    /// For a week's courts: what the others have on its date, at times that meet the week's. Each other's week has its
    /// own courts and times where it set them, its Social's otherwise, read as every other read of their weeks is
    /// (<see cref="SocialSchedule.ReadAsync(TennisDbContext, IReadOnlyCollection{Guid}, WeekRows, CancellationToken)"/>).
    /// </summary>
    public static async Task<IReadOnlyList<SocialCourtClash>> OfWeekAsync(
        TennisDbContext db,
        ManagerAccess access,
        ClaimsPrincipal user,
        Social social,
        SocialWeek week,
        DateTimeOffset now,
        CancellationToken cancellationToken)
    {
        var others = await OthersAsync(db, access, user, social, cancellationToken);
        var schedules = await SocialSchedule.ReadAsync(
            db, [.. others.Select(other => other.Social.Id)], WeekRows.Around(now, week.Date), cancellationToken);

        IEnumerable<SocialCourtClash> OnTheDate(Other other)
        {
            var theirs = schedules[other.Social.Id].Weeks.Week(week.Date, now);
            return theirs is { Status: not SocialSessionStatus.Cancelled } && Meet(TimesOf(week), TimesOf(theirs))
                ? Of(other, theirs.Courts)
                : [];
        }

        return [.. others.SelectMany(OnTheDate)];
    }

    /// <summary>
    /// The Club's other Socials still running on this one's weekday, untracked: each named as the caller may know it, the
    /// earliest first, then by that name.
    /// </summary>
    private static async Task<List<Other>> OthersAsync(
        TennisDbContext db, ManagerAccess access, ClaimsPrincipal user, Social social, CancellationToken cancellationToken)
    {
        var others = db.Socials.AsNoTracking()
            .Where(s => s.ClubId == social.ClubId && s.Id != social.Id && s.Weekday == social.Weekday && s.EndedAt == null);
        var seen = access.SeenSocials(user, others).Select(s => s.Id);
        return await others
            .Select(s => new { Social = s, Name = seen.Contains(s.Id) ? s.Name : Unnamed })
            .OrderBy(o => o.Social.StartTime)
            .ThenBy(o => o.Name)
            .ThenBy(o => o.Social.Id)
            .Select(o => new Other(o.Social, o.Name))
            .ToListAsync(cancellationToken);
    }

    /// <summary>Whether two times of one day meet: each starts before the other ends, so back to back don't.</summary>
    private static bool Meet((TimeOnly Start, TimeOnly End) one, (TimeOnly Start, TimeOnly End) other) =>
        one.Start < other.End && other.Start < one.End;

    private static (TimeOnly Start, TimeOnly End) TimesOf(SocialWeek week) => (week.Settings.StartTime, week.Settings.EndTime);

    private static IEnumerable<SocialCourtClash> Of(Other other, IEnumerable<Guid> courtIds) =>
        courtIds.Select(courtId => new SocialCourtClash(courtId, other.Name));
}
