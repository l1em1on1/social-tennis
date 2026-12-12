using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Players.Contracts;

namespace SocialTennis.Api.Features.Players;

/// <summary>
/// The holding User sets a Player's default times (#276): each weekday any
/// time or a window. A day the Player picks in a League takes its weekday's,
/// unless it has its own; the times never make a day free (owner, 2026-11-29).
/// All of them each time: it replaces the ones before.
/// </summary>
/// <remarks>
/// Another User's Player, or none: 404. Two saves at once take turns (<see cref="DefaultTimesLock"/>).
/// </remarks>
public static class SetDefaultTimes
{
    public static async Task<Results<NoContent, NotFound>> HandleAsync(
        Guid playerId,
        SetDefaultTimesRequest request,
        ClaimsPrincipal user,
        TennisDbContext db,
        CancellationToken cancellationToken)
    {
        var userId = user.UserId();
        if (!await HoldsAsync())
        {
            return TypedResults.NotFound();
        }

        await using var transaction = await DefaultTimesLock.BeginAsync(db, playerId, cancellationToken);
        // Again under the lock: deleting the User takes it too, so a Player deleted while this waited is refused here.
        if (!await HoldsAsync())
        {
            return TypedResults.NotFound();
        }

        await db.DefaultTimes.Where(t => t.PlayerId == playerId).ExecuteDeleteAsync(cancellationToken);
        db.DefaultTimes.AddRange(request.Days.Select(day => new DefaultTime { PlayerId = playerId, Weekday = day.Weekday, From = day.From, To = day.To }));
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();

        Task<bool> HoldsAsync() => db.Players.AnyAsync(p => p.Id == playerId && p.UserId == userId, cancellationToken);
    }
}
