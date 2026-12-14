using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Clubs.Contracts;

namespace SocialTennis.Api.Features.Clubs;

/// <summary>
/// A Club's manager gives a Player a Level in that Club, or takes it away (ADR-0038): the club's grouping, 1 to
/// 5 with 5 the strongest, which says who its Socials are for. For a member or someone asking to join; each Club sets
/// its own, so this leaves the Player's Level in any other Club alone. The holder sees it, and doesn't set it.
/// </summary>
/// <remarks>
/// A change is recorded with its time (<see cref="LevelChange"/>), since the worked-out Rating applies each Level from
/// when it was given (ADR-0044). The same Level again changes nothing, so it records nothing.
/// </remarks>
public static class SetClubMemberLevel
{
    public static async Task<Results<NoContent, NotFound>> HandleAsync(
        Guid clubId,
        Guid playerId,
        SetClubMemberLevelRequest request,
        TennisDbContext db,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        // The Level and its record together (EF Core docs, "ExecuteUpdate": it starts no transaction of its own).
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        var membership = db.ClubMemberships.Where(m => m.ClubId == clubId && m.PlayerId == playerId);
        // Conditional: a Player who isn't in the Club, or left it meanwhile, is a 404, not a Level for nobody.
        var changed = await membership
            .Where(m => m.Level != request.Level)
            .ExecuteUpdateAsync(set => set.SetProperty(m => m.Level, request.Level), cancellationToken);
        if (changed == 0)
        {
            return await membership.AnyAsync(cancellationToken) ? TypedResults.NoContent() : TypedResults.NotFound();
        }

        db.LevelChanges.Add(new LevelChange { PlayerId = playerId, ClubId = clubId, Level = request.Level, ChangedAt = clock.GetUtcNow() });
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
