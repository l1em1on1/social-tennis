using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.Players;

/// <summary>
/// One of the signed-in User's Players leaves a Club, or takes back a request
/// that is still waiting: both delete the membership. Leaving a Club the Player
/// isn't in is fine.
/// </summary>
/// <remarks>
/// Coming back means asking again: an invite was used up when it let the
/// Player in, and their invitations to the Club's Socials go with the
/// membership (<see cref="ClubMembers.RemoveAsync"/>). An unused invite for
/// another Club is left alone. A Player who leaves keeps their Teams' places
/// in the Club's Leagues, which its managers see on the Club
/// (<see cref="Clubs.GetClub"/>), but no longer sees those Leagues, nor any
/// Game they were to stand in, where they stay named until a regular on that
/// Side, or a manager of its League, takes them out.
/// </remarks>
public static class LeaveClub
{
    public static async Task<Results<NoContent, NotFound>> HandleAsync(
        Guid playerId,
        Guid clubId,
        ClaimsPrincipal user,
        TennisDbContext db,
        CancellationToken cancellationToken)
    {
        // Whether the User holds the Player, in the read for the email whose lock it takes.
        var userId = user.UserId();
        var email = await db.Players
            .Where(p => p.Id == playerId && p.UserId == userId)
            .Select(p => p.User!.Email)
            .SingleOrDefaultAsync(cancellationToken);
        if (email is null)
        {
            return TypedResults.NotFound();
        }

        await using var transaction = await ClubAdmission.LockEmailAsync(db, email, cancellationToken);
        await ClubMembers.RemoveAsync(db, clubId, playerId, cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
