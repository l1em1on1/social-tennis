using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;

namespace SocialTennis.Api.Features.Socials;

/// <summary>A Club's Socials as its list gives them: a Club's own list, and each Club's on the Socials tab.</summary>
internal static class ClubSocials
{
    /// <summary>The list's order: those running first, by weekday, start and name; then those ended, the latest first.</summary>
    public static IQueryable<Social> InOrder(IQueryable<Social> socials) =>
        socials
            .OrderBy(s => s.EndedAt != null)
            .ThenByDescending(s => s.EndedAt)
            .ThenBy(s => s.Weekday)
            .ThenBy(s => s.StartTime)
            .ThenBy(s => s.Name)
            .ThenBy(s => s.Id);

    /// <param name="next">Its next week, if it has one to come.</param>
    /// <param name="courts">The Club's courts by id, with their closures.</param>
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
            social.InvitationOnly,
            social.KeepScores,
            social.EndedAt,
            next is null ? null : SocialSessionSummary.Of(next, courts, runs),
            runs);
}
