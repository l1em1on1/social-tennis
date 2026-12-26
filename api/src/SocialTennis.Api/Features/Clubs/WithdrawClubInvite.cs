using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;

namespace SocialTennis.Api.Features.Clubs;

/// <summary>That email's Players then have to ask like anyone else.</summary>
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
