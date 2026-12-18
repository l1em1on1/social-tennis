using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;

namespace SocialTennis.Api.Features.Clubs;

/// <summary>
/// A Manager takes back an invite nobody has used yet (a used one is gone
/// already). That email's Players then have to ask like anyone else.
/// Withdrawing one already gone is fine; a Club that isn't there is a 404.
/// </summary>
public static class WithdrawClubInvite
{
    public static async Task<Results<NoContent, NotFound>> HandleAsync(
        Guid clubId,
        Guid inviteId,
        TennisDbContext db,
        CancellationToken cancellationToken)
    {
        if (!await db.Clubs.AnyAsync(c => c.Id == clubId, cancellationToken))
        {
            return TypedResults.NotFound();
        }

        // One statement, so no lock: a request racing it sees the invite or
        // doesn't, and either answer was true at that moment.
        await db.ClubInvites
            .Where(i => i.ClubId == clubId && i.Id == inviteId)
            .ExecuteDeleteAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
