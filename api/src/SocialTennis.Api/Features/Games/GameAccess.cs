using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.Games;

/// <summary>The one rule the Match screen and everything done from it ask (ADR-0017).</summary>
public static class GameAccess
{
    public static async Task<GameViewer> ViewerAsync(
        TennisDbContext db, ManagerAccess access, ClaimsPrincipal user, Guid leagueId, GameLineup lineup, CancellationToken cancellationToken)
    {
        var userId = user.UserId();
        var playing = lineup.Plays.Where(e => e.UserId == userId).Select(e => e.PlayerId).ToList();
        var league = db.Leagues.Where(l => l.Id == leagueId);
        var inClub = await ClubMembers.Active(db)
            .Where(m => m.Player.UserId == userId && league.Any(l => l.ClubId == m.ClubId))
            .Select(m => new
            {
                m.PlayerId,
                Counts = playing.Contains(m.PlayerId) || league.Any(l => l.Participants.Any(p => p.PlayerId == m.PlayerId)),
            })
            .ToListAsync(cancellationToken);
        return new GameViewer(
            lineup,
            [.. inClub.Select(p => p.PlayerId)],
            [.. inClub.Where(p => p.Counts).Select(p => p.PlayerId)],
            await access.RunsLeagueAsync(user, leagueId, cancellationToken));
    }
}

public sealed class GameViewer
{
    private readonly GameLineup lineup;
    private readonly IReadOnlyList<Guid> inClub;

    internal GameViewer(GameLineup lineup, IReadOnlyList<Guid> inClub, IReadOnlyList<Guid> counted, bool runsLeague)
    {
        this.lineup = lineup;
        this.inClub = inClub;
        Counted = counted;
        RunsLeague = runsLeague;
    }

    /// <summary>
    /// In its League's Club, and playing it, so a Substitute from outside the League too, or in its League.
    /// </summary>
    public IReadOnlyList<Guid> Counted { get; }

    public bool RunsLeague { get; }

    /// <summary>
    /// Anyone else is answered as if it weren't there. A Substitute sees only their Game: not the League's ladder or
    /// its other Games.
    /// </summary>
    public bool Sees => Counted.Count > 0 || RunsLeague;

    /// <summary>
    /// Still in the League's Club. One who left plays on in their Team, but nothing is done as them, by a manager
    /// neither.
    /// </summary>
    public bool ActsAs(Guid playerId) => inClub.Contains(playerId);

    public bool Plays(Guid playerId) => ActsAs(playerId) && lineup.PlaysIn(playerId);
}
