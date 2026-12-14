using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Clubs;

/// <summary>
/// A Player's membership of a Club, read under its row's lock, for a change that depends on what it was: a Level saved
/// fits the Rating from the Level before, so two saves at once take turns, and the second fits from the first's Level.
/// A row lock, not an advisory one, so it holds against any writer of the row, the revision before's included while it
/// serves on the same database (docs/architecture.md, "Release flow").
/// </summary>
internal static class MembershipLock
{
    /// <summary>
    /// The membership, tracked, locked until the open transaction ends; none if the Player isn't in the Club or asking.
    /// <c>FOR NO KEY UPDATE</c> is the lock an <c>UPDATE</c> of the row takes anyway (PostgreSQL docs, "Row-Level
    /// Locks"). Not composed over: EF Core would wrap it in a subquery (EF Core docs, "SQL Queries").
    /// </summary>
    public static async Task<ClubMembership?> ReadAsync(
        TennisDbContext db, Guid clubId, Guid playerId, CancellationToken cancellationToken) =>
        (await db.ClubMemberships
            .FromSql($"""SELECT * FROM "ClubMemberships" WHERE "ClubId" = {clubId} AND "PlayerId" = {playerId} FOR NO KEY UPDATE""")
            .ToListAsync(cancellationToken))
        .SingleOrDefault();
}
