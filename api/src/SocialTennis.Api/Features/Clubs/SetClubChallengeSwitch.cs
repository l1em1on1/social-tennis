using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Clubs.Contracts;

namespace SocialTennis.Api.Features.Clubs;

/// <summary>For new Challenges: one already made keeps its kind.</summary>
public static class SetClubChallengeSwitch
{
    public static async Task<Results<NoContent, NotFound>> HandleAsync(
        Guid clubId,
        SetClubChallengeSwitchRequest request,
        TennisDbContext db,
        CancellationToken cancellationToken)
    {
        var switched = await db.Clubs
            .Where(c => c.Id == clubId)
            .ExecuteUpdateAsync(set => set.SetProperty(c => c.LetsChallengesCount, request.LetsChallengesCount!.Value), cancellationToken);
        return switched == 0 ? TypedResults.NotFound() : TypedResults.NoContent();
    }
}
