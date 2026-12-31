using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Words;

namespace SocialTennis.Api.Notifications;

public sealed class LeagueRequestWaitingComposer(TennisDbContext db) : NotificationComposer<LeagueRequestWaiting>
{
    public override async Task<NotificationMessage?> ComposeAsync(LeagueRequestWaiting waiting, CancellationToken cancellationToken)
    {
        var (leagueId, playerId) = waiting;
        var asking = await db.Leagues
            .Where(l => l.Id == leagueId)
            .Select(l => new
            {
                l.Name,
                Club = l.Club.Name,
                Player = db.Players.Where(p => p.Id == playerId).Select(p => p.Name).SingleOrDefault(),
                Joining = db.LeagueJoinRequests
                    .Where(r => r.LeagueId == leagueId && r.PlayerId == playerId && r.Status == LeagueJoinRequestStatus.Pending)
                    .Select(r => new { Partner = r.Partner != null ? r.Partner.Name : null })
                    .SingleOrDefault(),
                Withdrawing = db.WithdrawalRequests.Any(
                    r => r.LeagueId == leagueId && r.PlayerId == playerId && r.Status == WithdrawalStatus.Pending),
            })
            .SingleOrDefaultAsync(cancellationToken);
        if (asking is not { Player: { } player } || (asking.Joining is null && !asking.Withdrawing))
        {
            return null;
        }

        return NotificationMessage.Of(
            asking.Joining is { } joining
                ? LeagueWords.AskingToJoin(player, joining.Partner, asking.Name, asking.Club)
                : LeagueWords.AskingToWithdraw(player, asking.Name, asking.Club),
            NotificationSubject.LeagueEntry(leagueId, playerId),
            $"/manage/leagues/{leagueId}");
    }
}
