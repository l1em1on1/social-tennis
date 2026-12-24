using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

/// <summary>
/// What an <see cref="ApprovalWaiting"/> says, on any channel: who asks to join which Club, and a link to where they're
/// answered. Read as it's sent: nothing when they've had their answer, or taken it back.
/// </summary>
public sealed class ApprovalWaitingComposer(TennisDbContext db) : NotificationComposer<ApprovalWaiting>
{
    public override async Task<NotificationMessage?> ComposeAsync(ApprovalWaiting waiting, CancellationToken cancellationToken)
    {
        var (clubId, playerId) = waiting;
        var request = await db.ClubMemberships
            .Where(m => m.ClubId == clubId && m.PlayerId == playerId && m.Status == ClubMembershipStatus.Pending)
            .Select(m => new { ClubName = m.Club.Name, m.Player.Name })
            .SingleOrDefaultAsync(cancellationToken);
        return request is null
            ? null
            : new NotificationMessage(
                NotificationSubject.Membership(clubId, playerId),
                $"{request.Name} is asking to join {request.ClubName}",
                "Someone's asking to join your club",
                ["They can't play there until a manager answers.", "Approve them if you know them, or decline."],
                new NotificationLink("See who's asking", $"/manage/clubs/{clubId}#asking"),
                []);
    }
}
