using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.Games;

/// <summary>
/// Who sees a League Game, and as which of their Players they act in it: the one rule its Match screen and everything
/// done from it ask (ADR-0017).
/// </summary>
public static class GameAccess
{
    /// <summary>What the signed-in User is to the Game: their Players in its League's Club, and whether they run the League.</summary>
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

/// <summary>The signed-in User, to one League Game (<see cref="GameAccess.ViewerAsync"/>).</summary>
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
    /// Their Players who count for the Game: in its League's Club, and playing it (by its <see cref="GameLineup"/>, so
    /// a Substitute from outside the League too) or in its League.
    /// </summary>
    public IReadOnlyList<Guid> Counted { get; }

    public bool RunsLeague { get; }

    /// <summary>
    /// Whether they see the Game: a Player of theirs counts for it, or they run the League. Anyone else is answered as
    /// if it weren't there, a Player removed from the Club, or who left, included: their Team keeps its place, and its
    /// Games. A Substitute sees only their Game: not the League's ladder or its other Games.
    /// </summary>
    public bool Sees => Counted.Count > 0 || RunsLeague;

    /// <summary>
    /// Whether a write may be made as this Player of theirs: one still in the League's Club. One removed, or who left,
    /// plays on in their Team, but nothing is done as them, by a manager neither.
    /// </summary>
    public bool ActsAs(Guid playerId) => inClub.Contains(playerId);

    /// <summary>Whether this Player of theirs plays the Game, for a write made as them: on its lineup, and still in the Club.</summary>
    public bool Plays(Guid playerId) => ActsAs(playerId) && lineup.PlaysIn(playerId);
}
