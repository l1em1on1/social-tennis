using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Leagues;

internal static class LeagueEnd
{
    /// <summary>One not started has no Stage, so it hasn't ended.</summary>
    public static IQueryable<League> Ended(TennisDbContext db) =>
        db.Leagues.Where(l => l.Stages.OrderByDescending(s => s.Number).Select(s => s.ClosedAt != null).FirstOrDefault());
}
