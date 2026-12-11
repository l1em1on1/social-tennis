using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Clubs.Contracts;

namespace SocialTennis.Api.Features.Clubs;

/// <summary>
/// A Club as its managers run it: how many are in it and how many emails it
/// has pre-approved, who is asking to join (oldest first), and who holds which
/// role there. Who is in it is <see cref="GetClubMembers"/>, a page at a time.
/// </summary>
public static class GetClub
{
    public static async Task<Results<Ok<GetClubResponse>, NotFound>> HandleAsync(
        Guid clubId,
        TennisDbContext db,
        CancellationToken cancellationToken)
    {
        var club = await db.Clubs
            .Where(c => c.Id == clubId)
            .Select(c => new
            {
                c.Id,
                c.Name,
                Members = db.ClubMemberships.Count(m => m.ClubId == c.Id && m.Status == ClubMembershipStatus.Active),
                Invites = db.ClubInvites.Count(i => i.ClubId == c.Id),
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

        return TypedResults.Ok(new GetClubResponse(club.Id, club.Name, club.Members, club.Invites, pending, roles));
    }
}
