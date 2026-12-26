using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

/// <summary>
/// What a <see cref="LeagueJoinAnswered"/> says, on any channel: whether the Player is in the League, with the partner they
/// named, and a link to it. A pair's goes to both, so it says who asked. The answer is read as it's sent: nothing when the request has gone, as when they've been
/// removed since.
/// </summary>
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

        var who = request.Partner is { } partner ? $"{request.Player} and {partner} are" : $"{request.Player} is";
        return new NotificationMessage(
            NotificationSubject.LeagueEntry(leagueId, playerId),
            request.Approved ? $"{who} in {request.League}" : $"{request.Player} didn't get into {request.League}",
            request.Approved ? "You're in a league" : "A league answered your request",
            [
                request.Approved
                    ? $"{(request.Partner is null ? "Your" : $"{request.Player}'s")} request to join has been approved."
                    : "Your request to join wasn't approved. Think it's a mix-up? Have a word with whoever runs the league.",
                request.Club,
            ],
            LeagueStageOpenedComposer.LinkTo(leagueId),
            []);
    }
}
