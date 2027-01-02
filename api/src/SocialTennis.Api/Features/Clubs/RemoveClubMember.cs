using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Challenges;
using SocialTennis.Api.Membership;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Clubs;

/// <summary>
/// Any invite left for the holder's email is deleted too, so it can't let the Player straight back in. They keep their
/// Teams' places in the Club's Leagues, listed in <see cref="GetClub"/>, and stay named as a Substitute where they
/// were.
/// </summary>
public static class RemoveClubMember
{
    public static async Task<Results<NoContent, NotFound>> HandleAsync(
        Guid clubId,
        Guid playerId,
        ClaimsPrincipal user,
        TennisDbContext db,
        Notifier notifier,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        if (!await db.Clubs.AnyAsync(c => c.Id == clubId, cancellationToken))
        {
            return TypedResults.NotFound();
        }

        var player = await db.Players
            .Where(p => p.Id == playerId)
            .Select(p => new { p.UserId, Email = p.User != null ? p.User.Email : null })
            .SingleOrDefaultAsync(cancellationToken);
        if (player is null)
        {
            return TypedResults.NoContent();
        }

        // A Former player has no email, so nothing to serialize with: just remove it.
        if (player.Email is not { } email)
        {
            await ClubMembers.RemoveAsync(db, clubId, playerId, cancellationToken);
            return TypedResults.NoContent();
        }

        await using var transaction = await ClubAdmission.LockEmailAsync(db, email, cancellationToken);
        var waited = await db.ClubMemberships.AnyAsync(
            m => m.ClubId == clubId && m.PlayerId == playerId && m.Status == ClubMembershipStatus.Pending, cancellationToken);
        var challenges = await LeftChallenge.CancelAsync(db, [playerId], clubId, clock.GetUtcNow(), cancellationToken);
        await ClubMembers.RemoveAsync(db, clubId, playerId, cancellationToken);
        await db.ClubInvites
            .Where(i => i.ClubId == clubId && i.Email == email)
            .ExecuteDeleteAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        LeftChallenge.Raise(notifier, challenges, user.UserId());
        // A member removed isn't told: only a request is waiting for an answer.
        if (waited && player.UserId is { } asker)
        {
            notifier.Raise(new ClubJoinAnswered(clubId, playerId, LetIn: false), NotificationAudience.Asker(asker, clubId, user.UserId()));
        }

        return TypedResults.NoContent();
    }
}
