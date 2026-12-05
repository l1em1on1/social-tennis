using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// A Club's manager, or a Social manager there, creates a Social (#15, ADR-0038). It runs weekly from the first date
/// on its weekday that hasn't started yet where the Club is, and that week is open for replies at once. A Social
/// manager runs what they create; a Club's manager runs every Social already, so isn't given it.
/// </summary>
public static class CreateSocial
{
    public static async Task<Results<Created<CreateSocialResponse>, NotFound, ValidationProblem>> HandleAsync(
        Guid clubId,
        CreateSocialRequest request,
        ClaimsPrincipal user,
        ManagerAccess access,
        TennisDbContext db,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        var timeZone = await db.Clubs.Where(c => c.Id == clubId).Select(c => c.TimeZone).SingleOrDefaultAsync(cancellationToken);
        if (timeZone is null)
        {
            return TypedResults.NotFound();
        }

        // Its courts are the Club's, and enabled (#352).
        if (SocialSchedule.CourtsRefused(request.CourtIds, await SocialSchedule.CourtsAsync(db, clubId, cancellationToken), []) is { } refused)
        {
            return refused;
        }

        var now = clock.GetUtcNow();
        var first = ClubCalendar.Today(timeZone, clock);
        while (Weekdays.Of(first) != request.Weekday)
        {
            first = first.AddDays(1);
        }

        if (ClubCalendar.Instant(first, request.StartTime, TimeZoneInfo.FindSystemTimeZoneById(timeZone)) <= now)
        {
            first = first.AddDays(7);
        }

        var social = new Social
        {
            Id = Guid.NewGuid(),
            ClubId = clubId,
            Name = request.Name.Trim(),
            Weekday = request.Weekday,
            FirstDate = first,
            CreatedAt = now,
        };
        SocialSchedule.Apply(social, request);
        db.Socials.Add(social);
        if (!await access.RunsClubAsync(user, clubId, cancellationToken))
        {
            db.SocialManagers.Add(new SocialManager { SocialId = social.Id, UserId = user.UserId(), AssignedAt = now });
        }

        await db.SaveChangesAsync(cancellationToken);
        return TypedResults.Created($"/socials/{social.Id}", new CreateSocialResponse(social.Id, social.Name, social.FirstDate));
    }
}
