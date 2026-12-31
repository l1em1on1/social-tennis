using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Words;

namespace SocialTennis.Api.Notifications;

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
            : NotificationMessage.Of(
                ClubWords.AskingToJoin(request.Name, request.ClubName),
                NotificationSubject.Membership(clubId, playerId),
                $"/manage/clubs/{clubId}#asking");
    }
}
