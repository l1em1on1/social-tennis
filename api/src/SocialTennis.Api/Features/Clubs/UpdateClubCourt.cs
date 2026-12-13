using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Clubs.Contracts;

namespace SocialTennis.Api.Features.Clubs;

/// <summary>
/// A Club's Manager changes one of its courts: its number, surface and lights. When it's closed is its closures'
/// (<see cref="AddCourtClosure"/>). A court is never deleted, so past weeks still show it.
/// </summary>
public static class UpdateClubCourt
{
    public static async Task<Results<NoContent, NotFound, ProblemHttpResult>> HandleAsync(
        Guid clubId,
        Guid courtId,
        UpdateClubCourtRequest request,
        TennisDbContext db,
        CancellationToken cancellationToken)
    {
        var court = await db.Courts.SingleOrDefaultAsync(c => c.Id == courtId && c.ClubId == clubId, cancellationToken);
        if (court is null)
        {
            return TypedResults.NotFound();
        }

        if (await db.Courts.AnyAsync(c => c.ClubId == clubId && c.Number == request.Number && c.Id != courtId, cancellationToken))
        {
            return AddClubCourt.NumberTaken(request.Number);
        }

        court.Number = request.Number;
        court.Surface = request.Surface;
        court.Lights = request.Lights;
        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException exception) when (exception.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            // Another court took the number meanwhile.
            return AddClubCourt.NumberTaken(request.Number);
        }

        return TypedResults.NoContent();
    }
}
