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
    /// <param name="actingPlayerId">
    /// On a write made as one of the User's Players, that Player: it must be in the League's Club too, not only another
    /// Player of theirs. Whether it plays the Game is the write's own rule (<see cref="GameRules"/>).
    /// </param>
    public static async Task<bool> SeesAsync(
        TennisDbContext db,
        ManagerAccess access,
        ClaimsPrincipal user,
        Guid leagueId,
        GameLineup lineup,
        Guid? actingPlayerId,
        CancellationToken cancellationToken)
    {
        var inClub = await InClubAsync(db, user, leagueId, lineup, cancellationToken);
        return (inClub.Any(p => p.Counts) && (actingPlayerId is not { } acting || inClub.Any(p => p.PlayerId == acting)))
            || await access.RunsLeagueAsync(user, leagueId, cancellationToken);
    }

    /// <summary>
    /// The signed-in User's Players who count for the Game: in its League's Club, and playing it or in its League. One
    /// removed from the Club, or who left, doesn't.
    /// </summary>
    public static async Task<List<Guid>> YoursAsync(
        TennisDbContext db, ClaimsPrincipal user, Guid leagueId, GameLineup lineup, CancellationToken cancellationToken) =>
        [.. (await InClubAsync(db, user, leagueId, lineup, cancellationToken)).Where(p => p.Counts).Select(p => p.PlayerId)];

    /// <summary>The User's Players in the League's Club, and whether each counts: plays the Game or is in the League.</summary>
    private static Task<List<PlayerInClub>> InClubAsync(
        TennisDbContext db, ClaimsPrincipal user, Guid leagueId, GameLineup lineup, CancellationToken cancellationToken)
    {
        var userId = user.UserId();
        var playing = lineup.Plays.Where(e => e.UserId == userId).Select(e => e.PlayerId).ToList();
        var league = db.Leagues.Where(l => l.Id == leagueId);
        return ClubMembers.Active(db)
            .Where(m => m.Player.UserId == userId && league.Any(l => l.ClubId == m.ClubId))
            .Select(m => new PlayerInClub(
                m.PlayerId,
                playing.Contains(m.PlayerId) || league.Any(l => l.Participants.Any(p => p.PlayerId == m.PlayerId))))
            .ToListAsync(cancellationToken);
    }

    private sealed record PlayerInClub(Guid PlayerId, bool Counts);
}
