using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;

namespace SocialTennis.Api.Notifications;

/// <summary>
/// What a <see cref="SocialInvited"/> says, on any channel: who's invited to which Social, at which Club, when it's
/// played, and a link to it. Read as it's sent: nothing when the invitation has been taken back meanwhile, or the
/// Social has ended.
/// </summary>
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
            // The Player too: a parent and a child invited to one Social are two pieces of news for one User.
            $"social-invitation:{invited.SocialId}:{invited.PlayerId}",
            $"You're invited to {invitation.Name}",
            [
                $"{invitation.PlayerName} is invited to {invitation.Name} at {invitation.ClubName}.",
                // As the app says when it's played: "Thursdays, 19:00–21:00".
                $"{invitation.Weekday}s, {invitation.StartTime:HH\\:mm}–{invitation.EndTime:HH\\:mm}",
                "Say you're in for the weeks you can play.",
            ],
            new NotificationLink("See the social", $"/socials/{invited.SocialId}"),
            []);
    }
}
