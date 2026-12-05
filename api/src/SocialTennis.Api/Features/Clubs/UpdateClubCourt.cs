using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Clubs.Contracts;
using SocialTennis.Api.Features.Socials;

namespace SocialTennis.Api.Features.Clubs;

/// <summary>
/// A Club's Manager changes one of its courts (#352): its number, surface and lights, and disables it while it can't be
/// played on, or enables it again. A court is never deleted: one gone for good stays disabled, so past weeks still show it.
/// </summary>
/// <remarks>
/// <list type="bullet">
/// <item><b>Disabled,</b> it can't be picked, and Socials' weeks still to start play without it; those that picked it keep
/// it, so it comes back. A week under way or played keeps it (<see cref="SocialWeeks"/>).</item>
/// <item><b>Enabled again,</b> it comes back to the weeks still to start. Those that started while it was disabled are
/// still played without it (<see cref="SocialWeeks.KeepCourts"/>).</item>
/// <item>Either way, under the lock of each Social that picks it, and at the time once they're all held.</item>
/// </list>
/// </remarks>
public static class UpdateClubCourt
{
    /// <summary>Advisory-lock class for a court's changes, apart from 1160001 to 1160007.</summary>
    private const int LockClass = 1_160_008;

    public static async Task<Results<NoContent, NotFound, ProblemHttpResult>> HandleAsync(
        Guid clubId,
        Guid courtId,
        UpdateClubCourtRequest request,
        TennisDbContext db,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        // Locked, so two changes to one court at once can't both enable it from what they read. Then each Social's.
        await db.Database.ExecuteSqlAsync(
            $"SELECT pg_advisory_xact_lock({LockClass}, hashtext({courtId.ToString()}))", cancellationToken);
        var court = await db.Courts.SingleOrDefaultAsync(c => c.Id == courtId && c.ClubId == clubId, cancellationToken);
        if (court is null)
        {
            return TypedResults.NotFound();
        }

        if (await db.Courts.AnyAsync(c => c.ClubId == clubId && c.Number == request.Number && c.Id != courtId, cancellationToken))
        {
            return AddClubCourt.NumberTaken(request.Number);
        }

        var enabling = court.DisabledAt is not null && !request.Disabled;
        var socialIds = enabling || (court.DisabledAt is null && request.Disabled)
            ? await LockSocialsAsync(db, clubId, courtId, cancellationToken)
            : [];
        // Read once every lock is held, so a week that started while this waited is one that has started.
        var now = clock.GetUtcNow();
        if (enabling)
        {
            foreach (var socialId in socialIds)
            {
                var schedule = (await SocialSchedule.LoadAsync(db, socialId, cancellationToken))!;
                db.SocialSessions.AddRange(schedule.Weeks.KeepCourts(now, courtId));
            }
        }

        court.Number = request.Number;
        court.Surface = request.Surface;
        court.Lights = request.Lights;
        court.DisabledAt = request.Disabled ? court.DisabledAt ?? now : null;
        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException exception) when (exception.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            // Another court took the number meanwhile.
            return AddClubCourt.NumberTaken(request.Number);
        }

        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }

    /// <summary>
    /// Before a court is disabled, or enabled again: the lock of each Social that picks it, or has a week that does, as
    /// any change to its weeks takes it, so a draw or a change made meanwhile waits and then sees the court as it is now.
    /// Taken in id order, so two of these can't wait on each other.
    /// </summary>
    /// <returns>Those Socials' ids.</returns>
    private static async Task<List<Guid>> LockSocialsAsync(TennisDbContext db, Guid clubId, Guid courtId, CancellationToken cancellationToken)
    {
        var socialIds = await db.Socials
            .Where(s => s.ClubId == clubId
                && (s.CourtIds.Contains(courtId)
                    || db.SocialSessions.Any(r => r.SocialId == s.Id && r.CourtIds != null && r.CourtIds.Contains(courtId))))
            .OrderBy(s => s.Id)
            .Select(s => s.Id)
            .ToListAsync(cancellationToken);
        foreach (var socialId in socialIds)
        {
            await SocialSchedule.TakeLockAsync(db, socialId, cancellationToken);
        }

        return socialIds;
    }
}
