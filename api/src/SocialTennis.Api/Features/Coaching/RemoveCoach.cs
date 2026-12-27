using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;

namespace SocialTennis.Api.Features.Coaching;

public static class RemoveCoach
{
    public static async Task<NoContent> HandleAsync(Guid clubId, Guid coachId, TennisDbContext db, CancellationToken cancellationToken)
    {
        await db.Coaches.Where(c => c.Id == coachId && c.ClubId == clubId).ExecuteDeleteAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
