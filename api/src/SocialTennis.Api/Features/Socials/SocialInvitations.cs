using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;

namespace SocialTennis.Api.Features.Socials;

/// <summary>What turning a Social invitation only and taking someone off its invitations share.</summary>
internal static class SocialInvitations
{
    /// <summary>
    /// Takes the replies of Players not invited off the weeks of an invitation-only Social that haven't started, as its
    /// managers' taking off does (<see cref="RemoveFromSocialList"/>), and has each week's draw follow: everyone's not
    /// invited, or only this Player's. The weeks that have started keep what they had, and guests stay. Saves what the
    /// context holds first. Under the Social's lock, with the weeks open now kept open.
    /// </summary>
    /// <param name="playerId">The one Player taken off the invitations; none for everyone not invited.</param>
    public static async Task TakeOffUninvitedAsync(
        TennisDbContext db, SocialSchedule schedule, DateTimeOffset now, Guid? playerId, CancellationToken cancellationToken)
    {
        await db.SaveChangesAsync(cancellationToken);
        var socialId = schedule.Social.Id;
        List<DateOnly> toStart = [.. schedule.Weeks.ToStart(now).Select(w => w.Date)];
        var invited = db.SocialInvitations.Where(i => i.SocialId == socialId).Select(i => i.PlayerId);
        var replies = db.SocialReplies.Where(r => r.SocialId == socialId
            && toStart.Contains(r.Date)
            && r.PlayerId != null
            && (playerId == null || r.PlayerId == playerId)
            && !invited.Contains(r.PlayerId.Value));
        var dates = await replies.Select(r => r.Date).Distinct().OrderBy(d => d).ToListAsync(cancellationToken);
        await replies.ExecuteDeleteAsync(cancellationToken);
        foreach (var date in dates)
        {
            await SocialDrawing.FollowAsync(db, socialId, date, cancellationToken);
        }
    }
}
