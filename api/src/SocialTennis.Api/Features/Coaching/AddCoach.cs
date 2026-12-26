using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Coaching.Contracts;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.Coaching;

public static class AddCoach
{
    public static async Task<Results<Created<AddCoachResponse>, NotFound>> HandleAsync(
        Guid clubId, AddCoachRequest request, TennisDbContext db, CancellationToken cancellationToken)
    {
        if (!await db.Clubs.AnyAsync(c => c.Id == clubId, cancellationToken))
        {
            return TypedResults.NotFound();
        }

        var coach = new Coach
        {
            Id = Guid.NewGuid(),
            ClubId = clubId,
            Name = request.Name.Trim(),
            Email = request.Email.Trim(),
            About = TextRules.Lines(request.About),
        };
        db.Coaches.Add(coach);
        await db.SaveChangesAsync(cancellationToken);
        return TypedResults.Created((string?)null, new AddCoachResponse(coach.Id));
    }
}
