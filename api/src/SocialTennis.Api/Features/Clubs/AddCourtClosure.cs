using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Clubs.Contracts;

namespace SocialTennis.Api.Features.Clubs;

/// <summary>
/// A Club's Manager closes one of its courts for some days (works, repairs), or until further notice. It changes no
/// week, draw or pick: the Socials' managers see it as a heads-up on the weeks it covers, and where they pick courts
/// (ADR-0045). Closures may overlap.
/// </summary>
public static class AddCourtClosure
{
    public static async Task<Results<Created<AddCourtClosureResponse>, NotFound>> HandleAsync(
        Guid clubId,
        Guid courtId,
        AddCourtClosureRequest request,
        TennisDbContext db,
        CancellationToken cancellationToken)
    {
        if (!await db.Courts.AnyAsync(c => c.Id == courtId && c.ClubId == clubId, cancellationToken))
        {
            return TypedResults.NotFound();
        }

        var closure = new CourtClosure { Id = Guid.NewGuid(), CourtId = courtId, FirstDay = request.FirstDay, LastDay = request.LastDay };
        db.CourtClosures.Add(closure);
        await db.SaveChangesAsync(cancellationToken);
        return TypedResults.Created((string?)null, new AddCourtClosureResponse(closure.Id));
    }
}
