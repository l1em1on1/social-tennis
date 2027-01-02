using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.PastResults.Contracts;
using SocialTennis.Api.Jobs;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.PastResults;

/// <summary>
/// For someone in the Club under another name: every file's games of the unclaimed Player become the member's, whose name
/// and Level stay, and the unclaimed Player goes.
/// </summary>
public static class LinkUnclaimedPlayer
{
    public static async Task<Results<NoContent, NotFound, ProblemHttpResult>> HandleAsync(
        Guid clubId,
        Guid playerId,
        LinkUnclaimedPlayerRequest request,
        TennisDbContext db,
        CancellationToken cancellationToken)
    {
        // The ratings' lock too: a run rating the unclaimed Player meanwhile would fail on storing it.
        await using var transaction = await PastResultsLock.BeginAsync(db, clubId, cancellationToken);
        await ClubRatingsLock.TakeAsync(db, clubId, cancellationToken);
        var unclaimed = db.Players
            .Where(p => p.Id == playerId && p.Memberships.Any(m => m.ClubId == clubId && m.Status == ClubMembershipStatus.Unclaimed));
        if (!await unclaimed.AnyAsync(cancellationToken))
        {
            return TypedResults.NotFound();
        }

        if (!await ClubMembers.Active(db).AnyAsync(m => m.ClubId == clubId && m.PlayerId == request.MemberId, cancellationToken))
        {
            return Refusals.Conflict(RefusalCode.NotAClubMember, "The Player isn't a member of the Club.");
        }

        var bound = db.PastResultPlayers.Where(b => b.PlayerId == playerId);
        await bound.ExecuteUpdateAsync(set => set.SetProperty(b => b.PlayerId, request.MemberId), cancellationToken);
        if (await PlaysThemselvesAsync(db, clubId, request.MemberId, cancellationToken))
        {
            // Returning without a commit rolls the move back.
            return Refusals.Conflict(RefusalCode.SamePlayerTwice, "A game has both of them in it.");
        }

        await unclaimed.ExecuteDeleteAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return TypedResults.NoContent();
    }

    private static async Task<bool> PlaysThemselvesAsync(TennisDbContext db, Guid clubId, Guid memberId, CancellationToken cancellationToken)
    {
        var uploads = await db.PastResultsUploads.AsNoTracking()
            .Where(u => u.ClubId == clubId && u.SavedAt != null && u.Players.Any(b => b.PlayerId == memberId))
            .Include(u => u.Results)
            .Include(u => u.Players)
            .AsSplitQuery()
            .ToListAsync(cancellationToken);
        var players = (await ClubMembers.Rated(db)
                .Where(m => m.ClubId == clubId)
                .Select(m => new { m.PlayerId, m.Player.Name })
                .ToListAsync(cancellationToken))
            .ConvertAll(p => (p.PlayerId, p.Name));
        return uploads.Exists(upload =>
            upload.Results.Exists(new PastResultNames(players, upload.Players.Select(b => (b.Name, b.PlayerId))).HasOnePlayerTwice));
    }
}
