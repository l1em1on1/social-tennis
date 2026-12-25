using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

/// <summary>
/// What a <see cref="ClubJoinAnswered"/> says, on any channel: whether the Player is in the Club, and what to do next. Read
/// as it's sent: nothing when it doesn't hold any more, since they've left, asked again or been let in after all.
/// </summary>
public sealed class ClubJoinAnsweredComposer(TennisDbContext db) : NotificationComposer<ClubJoinAnswered>
{
    public override async Task<NotificationMessage?> ComposeAsync(ClubJoinAnswered answered, CancellationToken cancellationToken)
    {
        var (clubId, playerId, letIn) = answered;
        var names = await db.Players
            .Where(p => p.Id == playerId)
            .SelectMany(p => db.Clubs.Where(c => c.Id == clubId), (p, c) => new
            {
                Player = p.Name,
                Club = c.Name,
                Status = p.Memberships.Where(m => m.ClubId == clubId).Select(m => (ClubMembershipStatus?)m.Status).SingleOrDefault(),
            })
            .SingleOrDefaultAsync(cancellationToken);
        if (names is null || names.Status != (letIn ? ClubMembershipStatus.Active : null))
        {
            return null;
        }

        return letIn
            ? new NotificationMessage(
                NotificationSubject.Membership(clubId, playerId),
                $"{names.Player} is in {names.Club}",
                "You're in a club",
                ["Your request to join has been approved.", "See the leagues and socials you can play in."],
                new NotificationLink("See what's on", "/"),
                [])
            : new NotificationMessage(
                NotificationSubject.Declined(clubId, playerId),
                $"{names.Player} wasn't let into {names.Club}",
                "A club answered your request",
                ["Your request to join wasn't approved.", "Think it's a mix-up? Have a word with whoever runs the club."],
                null,
                []);
    }
}
