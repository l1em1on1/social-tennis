using System.Globalization;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;

namespace SocialTennis.Api.Notifications;

/// <summary>
/// What a <see cref="LeagueStageOpened"/> says, on any channel: which League started, or which Stage it's on, from when to
/// when, and a link to it. Nothing once that Stage has closed. It names nobody's Division or opponents: it's one message
/// for everyone on the ladder.
/// </summary>
public sealed class LeagueStageOpenedComposer(TennisDbContext db) : NotificationComposer<LeagueStageOpened>
{
    internal static NotificationLink LinkTo(Guid leagueId) => new("See the league", $"/leagues/{leagueId}");

    public override async Task<NotificationMessage?> ComposeAsync(LeagueStageOpened opened, CancellationToken cancellationToken)
    {
        var stage = await db.Stages
            .Where(s => s.Id == opened.StageId && s.ClosedAt == null)
            .Select(s => new { s.Number, s.StartDate, s.EndDate, League = s.League.Name, Club = s.League.Club.Name })
            .SingleOrDefaultAsync(cancellationToken);
        if (stage is null)
        {
            return null;
        }

        return new NotificationMessage(
            NotificationSubject.League(opened.LeagueId),
            stage.Number == 1 ? $"{stage.League} has started" : $"{stage.League} is on to stage {stage.Number}",
            "You've new games to play",
            [
                "See who you're playing, and agree some dates.",
                $"Stage {stage.Number}: {Day(stage.StartDate)} to {Day(stage.EndDate)}",
                stage.Club,
            ],
            LinkTo(opened.LeagueId),
            []);
    }

    private static string Day(DateOnly date) => date.ToString("ddd d MMM", CultureInfo.InvariantCulture);
}
