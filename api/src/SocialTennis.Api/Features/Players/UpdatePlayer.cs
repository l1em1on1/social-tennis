using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Players.Contracts;

namespace SocialTennis.Api.Features.Players;

/// <summary>
/// The holding User changes a Player's Name and Gender. Another User's
/// Player is "not found", the same answer as one that doesn't exist, so ids
/// can't be probed. Level and Rating are not theirs to change: a Club manager
/// gives them, each Club its own Level (<see cref="Clubs.SetClubMemberLevel"/>,
/// <see cref="SetPlayerRating"/>; #15, #340).
/// </summary>
public static class UpdatePlayer
{
    public static async Task<Results<NoContent, NotFound>> HandleAsync(
        Guid playerId,
        UpdatePlayerRequest request,
        ClaimsPrincipal user,
        TennisDbContext db,
        CancellationToken cancellationToken)
    {
        var userId = user.UserId();
        var player = await db.Players
            .SingleOrDefaultAsync(p => p.Id == playerId && p.UserId == userId, cancellationToken);
        if (player is null)
        {
            return TypedResults.NotFound();
        }

        player.Name = request.Name.Trim();
        player.Gender = request.Gender;
        await db.SaveChangesAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
