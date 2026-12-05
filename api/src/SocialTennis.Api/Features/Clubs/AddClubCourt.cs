using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Clubs.Contracts;

namespace SocialTennis.Api.Features.Clubs;

/// <summary>
/// A Club's Manager adds one of its courts (#352): its number, surface and lights. Its Socials can pick it from then on.
/// Two courts of a Club can't share a number.
/// </summary>
public static class AddClubCourt
{
    public static async Task<Results<Created<AddClubCourtResponse>, NotFound, ProblemHttpResult>> HandleAsync(
        Guid clubId,
        AddClubCourtRequest request,
        TennisDbContext db,
        CancellationToken cancellationToken)
    {
        if (!await db.Clubs.AnyAsync(c => c.Id == clubId, cancellationToken))
        {
            return TypedResults.NotFound();
        }

        if (await db.Courts.AnyAsync(c => c.ClubId == clubId && c.Number == request.Number, cancellationToken))
        {
            return NumberTaken(request.Number);
        }

        var court = new Court { Id = Guid.NewGuid(), ClubId = clubId, Number = request.Number, Surface = request.Surface, Lights = request.Lights };
        db.Courts.Add(court);
        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException exception) when (exception.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            // Another Manager added that number meanwhile.
            return NumberTaken(request.Number);
        }

        return TypedResults.Created((string?)null, new AddClubCourtResponse(court.Id));
    }

    /// <summary>Another court of the Club has the number.</summary>
    internal static ProblemHttpResult NumberTaken(int number) =>
        TypedResults.Problem(
            statusCode: StatusCodes.Status409Conflict,
            type: "court-number-taken",
            title: $"This club has a court {number} already. Give this one another number.");
}
