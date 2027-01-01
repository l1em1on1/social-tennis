using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Membership;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Socials;

public static class InviteToSocial
{
    public static async Task<Results<NoContent, NotFound>> HandleAsync(
        Guid socialId,
        Guid playerId,
        ClaimsPrincipal user,
        TennisDbContext db,
        Notifier notifier,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        // The holder's admission lock, then the Social's, as adding to a week's list takes them: an invitation made
        // while the account is being deleted waits, then finds the Player in no Club.
        await using var transaction = await SocialLock.BeginForPlayerAsync(db, socialId, playerId, cancellationToken);
        if (await db.Socials.SingleOrDefaultAsync(s => s.Id == socialId, cancellationToken) is not { } social
            || !await ClubMembers.Active(db).AnyAsync(m => m.PlayerId == playerId && m.ClubId == social.ClubId, cancellationToken))
        {
            return TypedResults.NotFound();
        }

        if (!await AddAsync(db, social, playerId, clock.GetUtcNow(), cancellationToken))
        {
            return TypedResults.NoContent();
        }

        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        Tell(notifier, user, socialId, playerId, social.ClubId);
        return TypedResults.NoContent();
    }

    /// <summary>
    /// The caller holds the locks <see cref="SocialLock.BeginForPlayerAsync"/> takes, saves, commits, and only then
    /// calls <see cref="Tell"/>.
    /// </summary>
    internal static async Task<bool> AddAsync(TennisDbContext db, Social social, Guid playerId, DateTimeOffset now, CancellationToken cancellationToken)
    {
        if (await db.SocialInvitations.AnyAsync(i => i.SocialId == social.Id && i.PlayerId == playerId, cancellationToken))
        {
            return false;
        }

        db.SocialInvitations.Add(new SocialInvitation { SocialId = social.Id, PlayerId = playerId, InvitedAt = now });
        await SocialFollows.FollowAsync(db, social, playerId, cancellationToken);
        return true;
    }

    internal static void Tell(Notifier notifier, ClaimsPrincipal user, Guid socialId, Guid playerId, Guid clubId) =>
        notifier.Raise(new SocialInvited(socialId, playerId), NotificationAudience.HoldersOf([playerId], clubId, user.UserId(), asManager: true));
}
