using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Leagues.Contracts;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>Emails only for a manager of the Club, since two members can share a name (ADR-0024).</summary>
public static class GetAddablePlayers
{
    public static async Task<Results<Ok<GetAddablePlayersResponse>, NotFound>> HandleAsync(
        Guid leagueId,
        ClaimsPrincipal user,
        TennisDbContext db,
        ManagerAccess access,
        CancellationToken cancellationToken)
    {
        var clubId = await db.Leagues.Where(l => l.Id == leagueId).Select(l => (Guid?)l.ClubId).SingleOrDefaultAsync(cancellationToken);
        if (clubId is null)
        {
            return TypedResults.NotFound();
        }

        var emails = await access.RunsClubAsync(user, clubId.Value, cancellationToken);
        var players = await ClubMembers.Active(db)
            .Where(m => m.ClubId == clubId
                && !db.LeagueParticipants.Any(p => p.LeagueId == leagueId && p.PlayerId == m.PlayerId))
            .OrderBy(m => m.Player.Name)
            .ThenBy(m => m.PlayerId)
            .Select(m => new AddablePlayer(m.PlayerId, m.Player.Name, emails ? m.Player.User!.Email : null, m.Player.Gender))
            .ToListAsync(cancellationToken);

        return TypedResults.Ok(new GetAddablePlayersResponse(players, new PageInfo(players.Count)));
    }
}
