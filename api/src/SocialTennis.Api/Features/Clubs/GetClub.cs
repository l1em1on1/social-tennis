using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Clubs.Contracts;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.Clubs;

/// <summary>
/// A Club as its managers run it: how many are in it and how many emails it
/// has pre-approved, who is asking to join (oldest first), who holds which
/// role there, where Players no longer in it hold a place on a League's ladder, and which Rating it uses.
/// Who is in it is <see cref="GetClubMembers"/>, a page at a time.
/// </summary>
public static class GetClub
{
    public static async Task<Results<Ok<GetClubResponse>, NotFound>> HandleAsync(
        Guid clubId,
        TennisDbContext db,
        CancellationToken cancellationToken)
    {
        var members = ClubMembers.Active(db);
        var club = await db.Clubs
            .Where(c => c.Id == clubId)
            .Select(c => new
            {
                c.Id,
                c.Name,
                Members = members.Count(m => m.ClubId == c.Id),
                Invites = db.ClubInvites.Count(i => i.ClubId == c.Id),
                c.UsesWorkedOutRating,
            })
            .SingleOrDefaultAsync(cancellationToken);
        if (club is null)
        {
            return TypedResults.NotFound();
        }

        var pending = await db.ClubMemberships
            .Where(m => m.ClubId == clubId && m.Status == ClubMembershipStatus.Pending)
            .OrderBy(m => m.RequestedAt)
            .ThenBy(m => m.Player.Name)
            // Held by a User: a Former player asks to join no Club.
            .Select(m => new PendingClubMember(m.PlayerId, m.Player.Name, m.Player.User!.Email))
            .ToListAsync(cancellationToken);

        // Its managers first, then its League managers, then its Social managers: one entry for each role someone holds.
        var roles = await db.ClubRoles
            .Where(r => r.ClubId == clubId)
            .OrderBy(r => r.Kind)
            .ThenBy(r => r.User.Email)
            .Select(r => new ClubRoleSummary(r.UserId, r.User.Email, r.Kind))
            .ToListAsync(cancellationToken);

        var gone = await LeaguesWithPlayersGoneAsync(db, clubId, cancellationToken);
        return TypedResults.Ok(new GetClubResponse(
            club.Id, club.Name, club.Members, club.Invites, pending, roles, gone, club.UsesWorkedOutRating));
    }

    /// <summary>
    /// Its Leagues under way where a Team that hasn't withdrawn has a place on the ladder and a Player no longer in the
    /// Club: removed, gone by themselves, or a Former player. The Team plays on, and nothing withdraws it by itself:
    /// a manager withdraws it or swaps in a new partner. Latest start first, then by name.
    /// </summary>
    private static async Task<List<LeagueWithPlayersGone>> LeaguesWithPlayersGoneAsync(
        TennisDbContext db, Guid clubId, CancellationToken cancellationToken)
    {
        var members = ClubMembers.Active(db);
        var gone = await db.LadderPlaces
            // A Stage still open is the League's current one: an ended League's last is closed.
            .Where(p => p.Stage.League.ClubId == clubId && p.Stage.ClosedAt == null && p.Team.WithdrawnAt == null)
            .SelectMany(p => p.Team.Members)
            .Where(m => !members.Any(c => c.ClubId == clubId && c.PlayerId == m.PlayerId))
            .OrderByDescending(m => m.League.StartDate)
            .ThenBy(m => m.League.Name)
            .ThenBy(m => m.LeagueId)
            .ThenBy(m => m.Player.Name)
            .Select(m => new { m.LeagueId, League = m.League.Name, Player = m.Player.Name })
            .ToListAsync(cancellationToken);
        return
        [
            .. gone
                .GroupBy(m => (m.LeagueId, m.League))
                .Select(league => new LeagueWithPlayersGone(league.Key.LeagueId, league.Key.League, [.. league.Select(m => m.Player)])),
        ];
    }
}
