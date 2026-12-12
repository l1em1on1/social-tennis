using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.Games;

/// <summary>Who sees a League Game: the one rule its Match screen and everything done from it ask (ADR-0017).</summary>
public static class GameAccess
{
    /// <summary>
    /// Whether the signed-in User sees the Game: they hold a Player in its League's Club who plays it (by its
    /// <see cref="GameLineup"/>, so a Substitute from outside the League too) or is in its League, or they run the
    /// League. Anyone else is answered as if it weren't there, a Player removed from the Club, or who left, included:
    /// their Team keeps its place, and its Games. A Substitute sees only their Game: not the League's ladder or its
    /// other Games.
    /// </summary>
    public static async Task<bool> SeesAsync(
        TennisDbContext db, ManagerAccess access, ClaimsPrincipal user, Guid leagueId, GameLineup lineup, CancellationToken cancellationToken)
    {
        var userId = user.UserId();
        var playing = lineup.Plays.Where(e => e.UserId == userId).Select(e => e.PlayerId).ToList();
        var members = ClubMembers.Active(db);
        return await db.Leagues.AnyAsync(
                l => l.Id == leagueId && members.Any(m => m.ClubId == l.ClubId && m.Player.UserId == userId
                    && (playing.Contains(m.PlayerId) || l.Participants.Any(p => p.PlayerId == m.PlayerId))),
                cancellationToken)
            || await access.RunsLeagueAsync(user, leagueId, cancellationToken);
    }
}
