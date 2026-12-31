using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Words;

namespace SocialTennis.Api.Notifications;

public sealed class LeagueStageOpenedComposer(TennisDbContext db) : NotificationComposer<LeagueStageOpened>
{
    internal static string PathTo(Guid leagueId) => $"/leagues/{leagueId}";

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

        return NotificationMessage.Of(
            LeagueWords.StageOpened(stage.League, stage.Club, stage.Number, stage.StartDate, stage.EndDate),
            NotificationSubject.League(opened.LeagueId),
            PathTo(opened.LeagueId));
    }
}
