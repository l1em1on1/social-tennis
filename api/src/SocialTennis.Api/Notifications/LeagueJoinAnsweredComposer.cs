using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Words;

namespace SocialTennis.Api.Notifications;

public sealed class LeagueJoinAnsweredComposer(TennisDbContext db) : NotificationComposer<LeagueJoinAnswered>
{
    public override async Task<NotificationMessage?> ComposeAsync(LeagueJoinAnswered answered, CancellationToken cancellationToken)
    {
        var (leagueId, playerId) = answered;
        var request = await db.LeagueJoinRequests
            .Where(r => r.LeagueId == leagueId && r.PlayerId == playerId && r.Status != LeagueJoinRequestStatus.Pending)
            .Select(r => new
            {
                Player = r.Player.Name,
                Partner = r.Partner != null ? r.Partner.Name : null,
                League = r.League.Name,
                Club = r.League.Club.Name,
                Approved = r.Status == LeagueJoinRequestStatus.Approved,
            })
            .SingleOrDefaultAsync(cancellationToken);
        if (request is null)
        {
            return null;
        }

        return NotificationMessage.Of(
            request.Approved
                ? LeagueWords.LetIn(request.Player, request.Partner, request.League, request.Club)
                : LeagueWords.NotLetIn(request.Player, request.League, request.Club),
            NotificationSubject.LeagueEntry(leagueId, playerId),
            LeagueStageOpenedComposer.PathTo(leagueId));
    }
}
