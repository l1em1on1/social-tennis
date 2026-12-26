using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Players.Contracts;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.Players;

/// <summary>
/// The limit counts every Player the login holds, ones a Manager added too, but never refuses a Manager's own add.
/// </summary>
public static class CreatePlayer
{
    public static async Task<Results<Created<CreatePlayerResponse>, ProblemHttpResult>> HandleAsync(
        CreatePlayerRequest request,
        ClaimsPrincipal user,
        TennisDbContext db,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        var userId = user.UserId();
        var player = new Player
        {
            Id = Guid.NewGuid(),
            Name = request.Name.Trim(),
            Gender = request.Gender,
            UserId = userId,
            CreatedAt = clock.GetUtcNow(),
        };

        // A Manager may have invited this email, or the User may already be in a Club. Locked, so an invite made at
        // this moment can't miss the new Player.
        var email = EmailAddress.Normalize(user.FindFirstValue(ClaimTypes.Email)!);
        await using var transaction = await ClubAdmission.LockEmailAsync(db, email, cancellationToken);

        // Counted under the same per-email lock, so two adds at once can't both
        // slip in under the limit.
        if (await db.Players.CountAsync(p => p.UserId == userId, cancellationToken) >= Player.MaxPerUser)
        {
            return Refusals.Conflict(
                RefusalCode.PlayerLimit,
                title: $"A login can hold at most {Player.MaxPerUser} Players.",
                detail: "Ask a Manager to add any more.");
        }

        db.Players.Add(player);
        await ClubAdmission.AdmitNewPlayerAsync(db, userId, email, player.Id, player.CreatedAt, addedByUser: true, except: null, cancellationToken);

        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        // No Location: there is no route that reads a single Player. GET
        // /players lists them all, and that is where the new one appears.
        return TypedResults.Created((string?)null, new CreatePlayerResponse(player.Id, player.Name));
    }
}
