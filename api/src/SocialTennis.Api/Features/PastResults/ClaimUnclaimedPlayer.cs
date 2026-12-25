using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.PastResults.Contracts;
using SocialTennis.Api.Membership;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.PastResults;

/// <summary>
/// A Club's manager gives one of its unclaimed Players to the person, by their email: held by whoever signs in with it,
/// the Player is a member from now, with its Level, Rating and Past results. It's as a manager adding a Player by name
/// and email does (<c>AddClubPlayer</c>): the address's other Players come into the Club with it, it joins any Club that
/// invited the address, and nobody is emailed.
/// </summary>
/// <remarks>
/// A login already holding a Player with that name (any case) is refused, rather than given a second: the two can't be
/// made one. A Player that isn't one of the Club's unclaimed ones, claimed meanwhile or removed with its upload, is a 404.
/// </remarks>
public static class ClaimUnclaimedPlayer
{
    public static async Task<Results<NoContent, NotFound, ProblemHttpResult>> HandleAsync(
        Guid clubId,
        Guid playerId,
        ClaimUnclaimedPlayerRequest request,
        ClaimsPrincipal user,
        TennisDbContext db,
        Notifier notifier,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        var email = EmailAddress.Normalize(request.Email);
        var now = clock.GetUtcNow();

        // The Club's Past results lock first, so saving or removing them can't remove the Player as it's given; then the
        // email's, as adding a Player for it takes.
        await using var transaction = await PastResultsLock.BeginAsync(db, clubId, cancellationToken);
        await ClubAdmission.TakeEmailLockAsync(db, email, cancellationToken);
        var player = await db.Players
            .Where(p => p.Id == playerId && p.Memberships.Any(m => m.ClubId == clubId && m.Status == ClubMembershipStatus.Unclaimed))
            .SingleOrDefaultAsync(cancellationToken);
        if (player is null)
        {
            return TypedResults.NotFound();
        }

        var userId = await UserAccounts.EnsureAsync(db, email, now, cancellationToken);
        var held = await db.Players.Where(p => p.UserId == userId).Select(p => p.Name).ToListAsync(cancellationToken);
        if (held.Any(name => string.Equals(name, player.Name, StringComparison.OrdinalIgnoreCase)))
        {
            return Refusals.Conflict(
                RefusalCode.NameAlreadyHeld,
                "That address already has a player with this name, so this one can't be given to it.");
        }

        var waiting = await ClubAnswers.WaitingAsync(db, email, clubId, cancellationToken);
        await ClubAdmission.LetInAsync(db, email, clubId, now, cancellationToken);
        player.UserId = userId;
        await db.ClubMemberships
            .Where(m => m.ClubId == clubId && m.PlayerId == playerId)
            .ExecuteUpdateAsync(set => set.SetProperty(m => m.Status, ClubMembershipStatus.Active), cancellationToken);
        await ClubAdmission.AdmitNewPlayerAsync(db, userId, email, playerId, now, addedByUser: false, except: clubId, cancellationToken);
        await ClubAdmission.ApproveWaitingAsync(db, userId, clubId, cancellationToken);
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        ClubAnswers.RaiseLetIn(notifier, clubId, waiting, user.UserId());
        return TypedResults.NoContent();
    }
}
