using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Clubs.Queries;

internal static class GuestCredits
{
    public const int Limit = 50;

    public static IQueryable<SocialRoundPlace> Places(TennisDbContext db, Guid clubId) =>
        db.SocialRoundPlaces.Where(p => p.PlayerId == null && p.Draw.Session.Social.ClubId == clubId);

    public static DateOnly EarliestName(TimeProvider clock) =>
        DateOnly.FromDateTime(clock.GetUtcNow().AddMonths(-SocialReply.GuestNameMonths).UtcDateTime);
}
