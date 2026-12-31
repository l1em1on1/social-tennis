using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Games.Contracts;
using SocialTennis.Api.Features.Leagues;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.Games;

/// <summary>
/// Only for whoever may name one now, since it shows the Club's members to a Player who doesn't run anything
/// (ADR-0024). Naming checks again, so the list is only a guide.
/// </summary>
public static class GetSubstituteCandidates
{
    public static async Task<Results<Ok<GetSubstituteCandidatesResponse>, NotFound, ProblemHttpResult>> HandleAsync(
        Guid gameId,
        Guid? playerId,
        ClaimsPrincipal user,
        TennisDbContext db,
        ManagerAccess access,
        CancellationToken cancellationToken)
    {
        var userId = user.UserId();
        if (playerId is { } acting && !await HeldPlayers.IsHeldByAsync(db, acting, userId, cancellationToken))
        {
            return TypedResults.NotFound();
        }

        var (game, lineup, notFound, refusal) = await Substitutions.CheckAsync(db, access, user, gameId, playerId, null, cancellationToken);
        if (notFound)
        {
            return TypedResults.NotFound();
        }

        if (refusal is not null)
        {
            return refusal;
        }

        if (!game!.Allowed)
        {
            return Substitutions.Off();
        }

        // A withdrawn Team's regular doesn't get the Club's members.
        if (playerId is { } actingId ? !lineup!.CanNameOnSideOf(actingId) : !lineup!.AnyoneToNameFor)
        {
            return LeagueLadder.TeamWithdrawn();
        }

        var inGame = lineup!.Regulars.Concat(lineup.Plays).Select(e => e.PlayerId).Distinct().ToList();
        var candidates = await ClubMembers.Active(db)
            .Where(m => m.ClubId == game.ClubId && !inGame.Contains(m.PlayerId))
            .OrderBy(m => m.Player.Name)
            .ThenBy(m => m.PlayerId)
            .Select(m => new SubstituteCandidate(m.PlayerId, m.Player.Name))
            .ToListAsync(cancellationToken);
        return TypedResults.Ok(new GetSubstituteCandidatesResponse(candidates, new PageInfo(candidates.Count)));
    }
}
