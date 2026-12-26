using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.Leagues;

internal static class LeaguePlayers
{
    /// <summary>
    /// Still in the Club: one who left keeps their place, but nothing is done as them
    /// (<see cref="Games.GameViewer.ActsAs"/>).
    /// </summary>
    public static IQueryable<LeagueParticipant> ActingAs(TennisDbContext db, Guid leagueId, Guid playerId, Guid userId)
    {
        var members = ClubMembers.Active(db);
        return db.LeagueParticipants.Where(p => p.LeagueId == leagueId && p.PlayerId == playerId && p.Player.UserId == userId
            && members.Any(m => m.ClubId == p.League.ClubId && m.PlayerId == playerId));
    }
}
