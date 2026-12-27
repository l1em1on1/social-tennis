using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// A heads-up that never stops a pick. Every court the others have comes, picked or not, so the page follows its picks
/// before they're saved.
/// </summary>
internal static class CourtClashes
{
    /// <summary>Its name is only for those it's shown to.</summary>
    public const string Unnamed = "another social";

    private sealed record Other(Social Social, string Name);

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
                .Where(other => Overlap((social.StartTime, social.EndTime), (other.Social.StartTime, other.Social.EndTime)))
                .SelectMany(other => Of(other, other.Social.CourtIds.Where(courts.ContainsKey))),
        ];
    }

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
            var theirs = schedules.GetValueOrDefault(other.Social.Id)?.Weeks.Week(week.Date, now);
            return theirs is { Status: not SocialSessionStatus.Cancelled } && Overlap(TimesOf(week), TimesOf(theirs))
                ? Of(other, theirs.Courts)
                : [];
        }

        return [.. others.SelectMany(OnTheDate)];
    }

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

    /// <summary>Back to back don't.</summary>
    private static bool Overlap((TimeOnly Start, TimeOnly End) one, (TimeOnly Start, TimeOnly End) other) =>
        one.Start < other.End && other.Start < one.End;

    private static (TimeOnly Start, TimeOnly End) TimesOf(SocialWeek week) => (week.Settings.StartTime, week.Settings.EndTime);

    private static IEnumerable<SocialCourtClash> Of(Other other, IEnumerable<Guid> courtIds) =>
        courtIds.Select(courtId => new SocialCourtClash(courtId, other.Name));
}
