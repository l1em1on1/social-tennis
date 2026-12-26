using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Leagues.Contracts;

namespace SocialTennis.Api.Features.Leagues;

public static class CreateLeague
{
    public static async Task<Results<Created<CreateLeagueResponse>, NotFound>> HandleAsync(
        Guid clubId,
        CreateLeagueRequest request,
        ClaimsPrincipal user,
        ManagerAccess access,
        TennisDbContext db,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        if (!await db.Clubs.AnyAsync(c => c.Id == clubId, cancellationToken))
        {
            return TypedResults.NotFound();
        }

        var format = LeagueFormat.Of(request.Type);
        var divisional = request.Structure == LeagueStructure.Divisional;
        var league = new League
        {
            Id = Guid.NewGuid(),
            ClubId = clubId,
            Name = request.Name.Trim(),
            Type = request.Type,
            Structure = request.Structure,
            StartDate = request.StartDate,
            EndDate = request.EndDate,
            StageLength = request.StageLength,
            StageRoll = request.StageRoll,
            ScoreFormat = request.ScoreFormat,
            DivisionSize = divisional && format.FixedDivisionSize is null
                ? request.DivisionSize ?? League.DefaultDivisionSize
                : null,
            StandingsMode = divisional && format.HasStandingsMode
                ? request.StandingsMode ?? StandingsMode.Standard
                : null,
            SubstitutesAllowed = request.SubstitutesAllowed ?? true,
            ConfirmScores = request.ConfirmScores ?? false,
            CreatedAt = clock.GetUtcNow(),
        };
        db.Leagues.Add(league);
        if (!await access.RunsClubAsync(user, clubId, cancellationToken))
        {
            // A League manager runs what they create. A Club's manager needs no assignment, so isn't given one.
            db.LeagueManagers.Add(new LeagueManager { LeagueId = league.Id, UserId = user.UserId(), AssignedAt = league.CreatedAt });
        }

        await db.SaveChangesAsync(cancellationToken);

        return TypedResults.Created($"/leagues/{league.Id}", new CreateLeagueResponse(league.Id, league.Name));
    }
}
