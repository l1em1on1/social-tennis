using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// Its managers invite a member of the Social's Club to it: one list for the series, whichever week (CONTEXT.md,
/// Social). While the Social is invitation only, those invited see it and reply to its weeks, whatever its limits.
/// Once saved, the User holding the Player is told (<see cref="SocialInvited"/>). One invited already changes nothing,
/// and nobody is told again. A Player who isn't a member of the Club is a 404.
/// </summary>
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
        await using var transaction = await SocialSchedule.LockForPlayerAsync(db, socialId, playerId, cancellationToken);
        var clubId = await db.Socials.Where(s => s.Id == socialId).Select(s => (Guid?)s.ClubId).SingleOrDefaultAsync(cancellationToken);
        if (clubId is null
            || !await db.ClubMemberships.AnyAsync(
                m => m.PlayerId == playerId && m.ClubId == clubId && m.Status == ClubMembershipStatus.Active,
                cancellationToken))
        {
            return TypedResults.NotFound();
        }

        if (!await AddAsync(db, socialId, playerId, clock.GetUtcNow(), cancellationToken))
        {
            return TypedResults.NoContent();
        }

        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        Tell(notifier, user, socialId, playerId, clubId.Value);
        return TypedResults.NoContent();
    }

    /// <summary>
    /// Puts the Player on the Social's invite list, unless they're on it: true if they weren't. The caller holds the
    /// locks <see cref="SocialSchedule.LockForPlayerAsync"/> takes, saves, commits, and only then calls <see cref="Tell"/>.
    /// </summary>
    internal static async Task<bool> AddAsync(TennisDbContext db, Guid socialId, Guid playerId, DateTimeOffset now, CancellationToken cancellationToken)
    {
        if (await db.SocialInvitations.AnyAsync(i => i.SocialId == socialId && i.PlayerId == playerId, cancellationToken))
        {
            return false;
        }

        db.SocialInvitations.Add(new SocialInvitation { SocialId = socialId, PlayerId = playerId, InvitedAt = now });
        return true;
    }

    /// <summary>Once the invitation is saved, the Player's holder hears of it, unless they invited their own Player (ADR-0040).</summary>
    internal static void Tell(Notifier notifier, ClaimsPrincipal user, Guid socialId, Guid playerId, Guid clubId) =>
        notifier.Raise(new SocialInvited(socialId, playerId), NotificationAudience.HoldersOf([playerId], clubId, user.UserId()));
}
