using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Leagues;
using SocialTennis.Api.Words;

namespace SocialTennis.Api.Notifications;

public sealed class WithdrawalAnsweredComposer(TennisDbContext db) : NotificationComposer<WithdrawalAnswered>
{
    public override async Task<NotificationMessage?> ComposeAsync(WithdrawalAnswered answered, CancellationToken cancellationToken)
    {
        var request = await Withdrawals.AnswersStillTrue(db)
            .Where(r => r.Id == answered.RequestId && r.PlayerId != null)
            .Select(r => new
            {
                r.LeagueId,
                PlayerId = r.PlayerId!.Value,
                Player = r.Player!.Name,
                Partner = r.Team.Members.Where(m => m.PlayerId != r.PlayerId).Select(m => m.Player.Name).FirstOrDefault(),
                League = r.Team.League.Name,
                Club = r.Team.League.Club.Name,
                Accepted = r.Status == WithdrawalStatus.Accepted,
            })
            .SingleOrDefaultAsync(cancellationToken);
        if (request is null)
        {
            return null;
        }

        return NotificationMessage.Of(
            request.Accepted
                ? LeagueWords.Withdrawn(request.Player, request.Partner, request.League, request.Club)
                : LeagueWords.NotWithdrawn(request.Player, request.Partner, request.League, request.Club),
            NotificationSubject.LeagueEntry(request.LeagueId, request.PlayerId),
            LeagueStageOpenedComposer.PathTo(request.LeagueId));
    }
}
