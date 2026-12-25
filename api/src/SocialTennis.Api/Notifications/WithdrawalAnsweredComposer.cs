using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Leagues;

namespace SocialTennis.Api.Notifications;

/// <summary>
/// What a <see cref="WithdrawalAnswered"/> says, on any channel: whether the Team is out of the League or still in it, and
/// a link to it. In doubles it names both, and who asked, as it goes to both. Read as it's sent: nothing once the answer
/// no longer stands (<see cref="Withdrawals.AnswersStanding"/>).
/// </summary>
public sealed class WithdrawalAnsweredComposer(TennisDbContext db) : NotificationComposer<WithdrawalAnswered>
{
    public override async Task<NotificationMessage?> ComposeAsync(WithdrawalAnswered answered, CancellationToken cancellationToken)
    {
        var request = await Withdrawals.AnswersStanding(db)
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

        var both = request.Partner is not null;
        var who = both ? $"{request.Player} and {request.Partner}" : request.Player;
        var asked = both ? $"{request.Player}'s request to withdraw" : "Your request to withdraw";
        return new NotificationMessage(
            NotificationSubject.LeagueEntry(request.LeagueId, request.PlayerId),
            request.Accepted
                ? $"{who} {(both ? "have" : "has")} withdrawn from {request.League}"
                : $"{who} {(both ? "are" : "is")} still in {request.League}",
            "A league answered a request to withdraw",
            [
                request.Accepted
                    ? $"{asked} has been approved."
                    : $"{asked} wasn't approved. Think it's a mix-up? Have a word with whoever runs the league.",
                request.Club,
            ],
            LeagueStageOpenedComposer.LinkTo(request.LeagueId),
            []);
    }
}
