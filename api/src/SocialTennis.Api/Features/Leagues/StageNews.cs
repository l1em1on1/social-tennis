using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Leagues;

public sealed record StageNews(Guid LeagueId, Guid ClubId, Guid StageId, IReadOnlyList<Guid> PlayerIds)
{
    /// <summary>Save the Stage first, in the transaction that opens it.</summary>
    public static async Task<StageNews> OfAsync(TennisDbContext db, Guid leagueId, Guid stageId, CancellationToken cancellationToken)
    {
        var clubId = await db.Leagues.Where(l => l.Id == leagueId).Select(l => l.ClubId).SingleAsync(cancellationToken);
        var players = await db.LeagueParticipants
            .Where(p => p.LeagueId == leagueId && db.LadderPlaces.Any(place => place.StageId == stageId && place.TeamId == p.TeamId))
            .Select(p => p.PlayerId)
            .ToListAsync(cancellationToken);
        return new StageNews(leagueId, clubId, stageId, players);
    }

    public void Raise(Notifier notifier, Guid? openedBy) =>
        notifier.Raise(new LeagueStageOpened(LeagueId, StageId), NotificationAudience.HoldersOf(PlayerIds, ClubId, openedBy, asManager: true));
}
