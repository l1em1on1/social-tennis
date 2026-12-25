using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

/// <summary>
/// What a <see cref="LeagueRequestWaiting"/> says, on any channel: who asks to join which League, with which partner, or to
/// withdraw from it, and a link to where they're answered. Read as it's sent: nothing when they've had their answer, or
/// taken it back. A Player asks for one or the other: only one in the League can withdraw.
/// </summary>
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
        if (asking is null || (asking.Joining is null && !asking.Withdrawing))
        {
            return null;
        }

        var partner = asking.Joining?.Partner is { } name ? $" with {name}" : "";
        return new NotificationMessage(
            NotificationSubject.LeagueEntry(leagueId, playerId),
            asking.Joining is null
                ? $"{asking.Player} is asking to withdraw from {asking.Name}"
                : $"{asking.Player} is asking to join {asking.Name}{partner}",
            "Someone's waiting for your answer",
            [asking.Joining is null ? "They're still in it until you answer." : "They're not in it until you answer.", asking.Club],
            new NotificationLink("Answer them", $"/manage/leagues/{leagueId}"),
            []);
    }
}
