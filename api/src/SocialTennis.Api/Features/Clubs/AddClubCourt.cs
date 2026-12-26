using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Clubs.Contracts;

namespace SocialTennis.Api.Features.Clubs;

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

    internal static ProblemHttpResult NumberTaken(int number) =>
        Refusals.Conflict(
            RefusalCode.CourtNumberTaken,
            title: $"This club has a court {number} already. Give this one another number.");
}
