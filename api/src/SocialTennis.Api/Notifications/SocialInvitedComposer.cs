using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Words;

namespace SocialTennis.Api.Notifications;

public sealed class SocialInvitedComposer(TennisDbContext db) : NotificationComposer<SocialInvited>
{
    public override async Task<NotificationMessage?> ComposeAsync(SocialInvited invited, CancellationToken cancellationToken)
    {
        var invitation = await db.SocialInvitations
            .Where(i => i.SocialId == invited.SocialId && i.PlayerId == invited.PlayerId && i.Social.EndedAt == null)
            .Select(i => new
            {
                PlayerName = i.Player.Name,
                i.Social.Name,
                ClubName = i.Social.Club.Name,
                i.Social.Weekday,
                i.Social.StartTime,
                i.Social.EndTime,
            })
            .SingleOrDefaultAsync(cancellationToken);
        if (invitation is null)
        {
            return null;
        }

        return NotificationMessage.Of(
            SocialWords.Invited(
                invitation.PlayerName, invitation.Name, invitation.ClubName, invitation.Weekday, invitation.StartTime, invitation.EndTime),
            NotificationSubject.Invitation(invited.SocialId, invited.PlayerId),
            $"/socials/{invited.SocialId}");
    }
}
