using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;

namespace SocialTennis.Api.Features.Socials;

internal static class SocialInvitations
{
    /// <summary>
    /// The weeks that have started keep what they had, and guests stay. Saves what the context holds first. Under the
    /// Social's lock, with the weeks open now kept open.
    /// </summary>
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
