using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Games.Contracts;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.Games;

/// <summary>
/// Who could stand in for a regular Player in a League Game, by name: every active member of the League's
/// Club who isn't already in the Game. Only for whoever may name one now (<see cref="Substitutions"/>), since it
/// shows the Club's members to a Player who doesn't run anything (ADR-0024). Naming checks again, so the list is
/// only a guide.
/// </summary>
/// <remarks>
/// <c>playerId</c> in the route is the Acting Player, a regular of the Game on either Side; none
/// (<see cref="GetSubstituteCandidatesAsManager"/>), the User acts as a manager of the League. An Acting Player the User doesn't hold, or a Game they can't see: 404. Otherwise 403
/// <c>not-on-side</c>; 409 <c>already-scored</c>, <c>stage-closed</c> or <c>not-played</c>; 409
/// <c>substitutes-off</c> in a League that doesn't allow them; or 409 <c>team-withdrawn</c> with nobody on the
/// Acting Player's Side (for a manager, in the Game) to name one for.
/// </remarks>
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

        // Only someone who has anyone to name one for gets the Club's members: not a withdrawn Team's regular.
        if (playerId is { } actingId ? !lineup!.CanNameOnSideOf(actingId) : !lineup!.AnyoneToNameFor)
        {
            return Substitutions.TeamWithdrawn();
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
