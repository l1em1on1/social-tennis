using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;

namespace SocialTennis.Api.Features.Socials;

internal static class ClubSocials
{
    public static IQueryable<Social> InOrder(IQueryable<Social> socials) =>
        socials
            .OrderBy(s => s.EndedAt != null)
            .ThenByDescending(s => s.EndedAt)
            .ThenBy(s => s.Weekday)
            .ThenBy(s => s.StartTime)
            .ThenBy(s => s.Name)
            .ThenBy(s => s.Id);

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
