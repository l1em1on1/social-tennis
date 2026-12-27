using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Coaching.Contracts;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.Coaching;

public static class UpdateCoach
{
    public static async Task<Results<NoContent, NotFound>> HandleAsync(
        Guid clubId, Guid coachId, UpdateCoachRequest request, TennisDbContext db, CancellationToken cancellationToken)
    {
        if (await db.Coaches.SingleOrDefaultAsync(c => c.Id == coachId && c.ClubId == clubId, cancellationToken) is not { } coach)
        {
            return TypedResults.NotFound();
        }

        coach.Name = request.Name.Trim();
        coach.Email = request.Email.Trim();
        coach.About = TextRules.Lines(request.About);
        await db.SaveChangesAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
