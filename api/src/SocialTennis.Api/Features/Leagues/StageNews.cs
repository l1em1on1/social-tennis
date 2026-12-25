using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>
/// The Stage a League has just opened, and who's on its ladder, to tell them of it once it's committed
/// (<see cref="LeagueStageOpened"/>): starting the League, a manager's close and the auto-roll job's all do.
/// </summary>
public sealed record StageNews(Guid LeagueId, Guid ClubId, Guid StageId, IReadOnlyList<Guid> PlayerIds)
{
    /// <summary>Read in the transaction that opens it, once it's saved.</summary>
    public static async Task<StageNews> OfAsync(TennisDbContext db, Guid leagueId, Guid stageId, CancellationToken cancellationToken)
    {
        var clubId = await db.Leagues.Where(l => l.Id == leagueId).Select(l => l.ClubId).SingleAsync(cancellationToken);
        var players = await db.LeagueParticipants
            .Where(p => p.LeagueId == leagueId && db.LadderPlaces.Any(place => place.StageId == stageId && place.TeamId == p.TeamId))
            .Select(p => p.PlayerId)
            .ToListAsync(cancellationToken);
        return new StageNews(leagueId, clubId, stageId, players);
    }

    /// <param name="notifier">Where it's raised.</param>
    /// <param name="openedBy">The User who opened it; none for a job.</param>
    public void Raise(Notifier notifier, Guid? openedBy) =>
        notifier.Raise(new LeagueStageOpened(LeagueId, StageId), NotificationAudience.HoldersOf(PlayerIds, ClubId, openedBy));
}
