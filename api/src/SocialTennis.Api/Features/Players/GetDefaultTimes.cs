using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Players.Contracts;

namespace SocialTennis.Api.Features.Players;

/// <summary>
/// Theirs alone: a Game's other Players see only the times everyone in it shares (<see cref="Games.GetGame"/>).
/// </summary>
public static class GetDefaultTimes
{
    public static async Task<Results<Ok<DefaultTimes>, NotFound>> HandleAsync(
        Guid playerId,
        ClaimsPrincipal user,
        TennisDbContext db,
        CancellationToken cancellationToken)
    {
        var userId = user.UserId();
        if (!await HeldPlayers.IsHeldByAsync(db, playerId, userId, cancellationToken))
        {
            return TypedResults.NotFound();
        }

        var days = await db.DefaultTimes
            .Where(t => t.PlayerId == playerId)
            .OrderBy(t => t.Weekday)
            .Select(t => new WeekdayTimes(t.Weekday, t.From, t.To))
            .ToListAsync(cancellationToken);
        return TypedResults.Ok(new DefaultTimes(days));
    }
}
