using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;

namespace SocialTennis.Api.Features.Socials;

/// <summary>A Club's Socials as its list gives them: a Club's own list, and each Club's on the Socials tab.</summary>
internal static class ClubSocials
{
    /// <summary>
    /// Each with its next week: those running first, by weekday, start and name; then those ended, the latest first.
    /// </summary>
    /// <param name="rows">The weeks with a row, by Social.</param>
    /// <param name="courts">The Club's courts by id.</param>
    public static IEnumerable<(Social Social, SocialWeek? Next)> InOrder(
        IEnumerable<Social> socials,
        ILookup<Guid, SocialSession> rows,
        string timeZone,
        IReadOnlyDictionary<Guid, Court> courts,
        DateTimeOffset now) =>
        socials
            .OrderBy(s => s.EndedAt is not null)
            .ThenByDescending(s => s.EndedAt)
            .ThenBy(s => s.Weekday)
            .ThenBy(s => s.StartTime)
            .ThenBy(s => s.Name)
            .ThenBy(s => s.Id)
            .Select(s => (s, new SocialWeeks(s, rows[s.Id], timeZone, courts).Next(now)));

    /// <param name="runs">The caller runs it.</param>
    public static ClubSocial Row(Social social, SocialWeek? next, IReadOnlyDictionary<Guid, Court> courts, bool runs) =>
        new(
            social.Id,
            social.Name,
            social.Weekday,
            social.StartTime,
            social.EndTime,
            SocialCourt.OfSocial(social, courts),
            social.Format,
            social.RiverStart,
            social.Singles,
            social.MinLevel,
            social.MaxLevel,
            social.Gender,
            social.KeepScores,
            social.EndedAt,
            next is null ? null : SocialSessionSummary.Of(next, courts),
            runs);
}
