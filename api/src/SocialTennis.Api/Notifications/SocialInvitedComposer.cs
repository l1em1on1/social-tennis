using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;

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

        return new NotificationMessage(
            NotificationSubject.Invitation(invited.SocialId, invited.PlayerId),
            $"You're invited to {invitation.Name}",
            "You're invited to a social",
            [
                $"{invitation.PlayerName} is invited to {invitation.Name} at {invitation.ClubName}.",
                $"{invitation.Weekday}s, {GameNews.Times(invitation.StartTime, invitation.EndTime)}",
                "Say you're in for the weeks you can play.",
            ],
            new NotificationLink("See the social", $"/socials/{invited.SocialId}"),
            []);
    }
}
