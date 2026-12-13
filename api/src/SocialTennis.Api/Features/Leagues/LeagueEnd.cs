using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>When a League has ended: one rule for a Club's Leagues, a Player's, and asking to join one.</summary>
internal static class LeagueEnd
{
    /// <summary>
    /// The Leagues that have ended: their latest Stage is closed, since closing the last opens no other
    /// (<see cref="StageClose"/>). One not started has no Stage, so it hasn't ended.
    /// </summary>
    public static IQueryable<League> Ended(TennisDbContext db) =>
        db.Leagues.Where(l => l.Stages.OrderByDescending(s => s.Number).Select(s => s.ClosedAt != null).FirstOrDefault());
}
