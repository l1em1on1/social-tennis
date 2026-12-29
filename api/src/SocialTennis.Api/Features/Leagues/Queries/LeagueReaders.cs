using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.Leagues.Queries;

internal static class LeagueReaders
{
    // Leaving the club removes access to both the ladder and stats even if the team keeps its place.
    public static IQueryable<LeagueParticipant> Participants(TennisDbContext db, Guid userId)
    {
        var members = ClubMembers.Active(db);
        return db.LeagueParticipants.Where(p => p.Player.UserId == userId
            && members.Any(m => m.ClubId == p.League.ClubId && m.PlayerId == p.PlayerId));
    }
}
