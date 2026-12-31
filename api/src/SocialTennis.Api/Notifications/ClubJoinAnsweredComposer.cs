using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Words;

namespace SocialTennis.Api.Notifications;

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
            ? NotificationMessage.Of(ClubWords.LetIn(names.Player, names.Club), NotificationSubject.Membership(clubId, playerId), "/")
            : NotificationMessage.Of(ClubWords.NotLetIn(names.Player, names.Club), NotificationSubject.Declined(clubId, playerId), path: null);
    }
}
