using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Games;

/// <summary>Who sees a League Game: the one rule its Match screen and everything done from it ask (ADR-0017).</summary>
public static class GameAccess
{
    /// <summary>
    /// Whether the signed-in User sees the Game: they hold a Player who plays it (by its <see cref="GameLineup"/>,
    /// so a Substitute from outside the League too, #11), or one in its League, or they run the League. Anyone else
    /// is answered as if it weren't there. A Substitute sees only their Game: not the League's ladder or its other Games.
    /// </summary>
    public static async Task<bool> SeesAsync(
        TennisDbContext db, ManagerAccess access, ClaimsPrincipal user, Guid leagueId, GameLineup lineup, CancellationToken cancellationToken)
    {
        var userId = user.UserId();
        return lineup.Plays.Any(e => e.UserId == userId)
            || await db.LeagueParticipants.AnyAsync(p => p.LeagueId == leagueId && p.Player.UserId == userId, cancellationToken)
            || await access.RunsLeagueAsync(user, leagueId, cancellationToken);
    }
}
