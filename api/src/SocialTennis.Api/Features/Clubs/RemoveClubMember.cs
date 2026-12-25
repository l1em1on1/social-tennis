using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Membership;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Clubs;

/// <summary>
/// A Manager declines a request to join, or removes a member: both delete the
/// row. The Player can ask again, and a Manager decides again. Removing someone
/// already gone is fine; a Club that isn't there is a 404.
/// </summary>
/// <remarks>
/// Their invitations to the Club's Socials go with the membership
/// (<see cref="ClubMembers.RemoveAsync"/>). Any invite left for the holder's
/// email is deleted too, so it can't let the Player straight back in. Invites
/// are used up on joining, so normally there is none. The User's other Players stay, and while one of them is a
/// member, this Player can come back by asking (the app is informal). A
/// Player removed keeps their Teams' places in the Club's Leagues, listed on
/// the Club (<see cref="GetClub"/>), but no longer sees those Leagues. They
/// stay named as a Substitute where they were: a regular on that Side, or a
/// manager of its League, takes them out.
/// </remarks>
public static class RemoveClubMember
{
    public static async Task<Results<NoContent, NotFound>> HandleAsync(
        Guid clubId,
        Guid playerId,
        ClaimsPrincipal user,
        TennisDbContext db,
        Notifier notifier,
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
        await ClubMembers.RemoveAsync(db, clubId, playerId, cancellationToken);
        await db.ClubInvites
            .Where(i => i.ClubId == clubId && i.Email == email)
            .ExecuteDeleteAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        // A member removed isn't told: only a request is waiting for an answer.
        if (waited && player.UserId is { } asker)
        {
            notifier.Raise(new ClubJoinAnswered(clubId, playerId, LetIn: false), NotificationAudience.Asker(asker, clubId, user.UserId()));
        }

        return TypedResults.NoContent();
    }
}
