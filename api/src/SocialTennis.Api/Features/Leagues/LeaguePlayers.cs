using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>A League's Players, for what one of them does in it outside a Game.</summary>
internal static class LeaguePlayers
{
    /// <summary>
    /// This Player's place in the League, for a write made as them: the User holds them, and they're still in the
    /// League's Club. One removed, or who left, keeps their place, but nothing is done as them, as in a Game
    /// (<see cref="Games.GameViewer.ActsAs"/>): the Club's managers settle what they hold.
    /// </summary>
    public static IQueryable<LeagueParticipant> ActingAs(TennisDbContext db, Guid leagueId, Guid playerId, Guid userId)
    {
        var members = ClubMembers.Active(db);
        return db.LeagueParticipants.Where(p => p.LeagueId == leagueId && p.PlayerId == playerId && p.Player.UserId == userId
            && members.Any(m => m.ClubId == p.League.ClubId && m.PlayerId == playerId));
    }
}
