using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Coaching.Contracts;

namespace SocialTennis.Api.Features.Coaching;

public static class CreateCoachingSession
{
    public static async Task<Results<Created<CreateCoachingSessionResponse>, NotFound>> HandleAsync(
        Guid clubId, CreateCoachingSessionRequest request, TennisDbContext db, CancellationToken cancellationToken)
    {
        if (!await db.Clubs.AnyAsync(c => c.Id == clubId, cancellationToken))
        {
            return TypedResults.NotFound();
        }

        var session = new CoachingSession { Id = Guid.NewGuid(), ClubId = clubId, Name = request.Name };
        CoachingTimetable.Apply(session, request);
        db.CoachingSessions.Add(session);
        await db.SaveChangesAsync(cancellationToken);
        return TypedResults.Created((string?)null, new CreateCoachingSessionResponse(session.Id));
    }
}
