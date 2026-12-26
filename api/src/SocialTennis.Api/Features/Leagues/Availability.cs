using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.Leagues;

internal static class Availability
{
    /// <summary>
    /// Null unless the User holds the Player, who's still in the Club, and in the League or standing in for one of the
    /// Stage's Games still to play.
    /// </summary>
    public static async Task<CurrentStage?> OpenStageAsync(
        TennisDbContext db, Guid leagueId, Guid playerId, Guid userId, CancellationToken cancellationToken)
    {
        var members = ClubMembers.Active(db);
        var stage = await db.Leagues
            .Where(l => l.Id == leagueId
                && db.Players.Any(p => p.Id == playerId && p.UserId == userId)
                && members.Any(m => m.ClubId == l.ClubId && m.PlayerId == playerId))
            .Select(l => l.Stages
                .OrderByDescending(s => s.Number)
                .Select(s => new CurrentStage(s.Id, s.Number, s.StartDate, s.EndDate, s.ClosedAt != null, l.EndDate, l.Club.TimeZone))
                .FirstOrDefault())
            .SingleOrDefaultAsync(cancellationToken);
        if (stage is null)
        {
            return null;
        }

        var takesPart = await db.LeagueParticipants.AnyAsync(p => p.LeagueId == leagueId && p.PlayerId == playerId, cancellationToken)
            || await db.GameSubstitutes.AnyAsync(
                s => s.LeagueId == leagueId && s.SubstitutePlayerId == playerId
                    && s.Game.StageId == stage.Id && s.Game.Score == null && s.Game.VoidedAt == null,
                cancellationToken);
        return takesPart ? stage : null;
    }

    /// <summary>TimeZone is the Club's, for today (ADR-0016).</summary>
    public sealed record CurrentStage(
        Guid Id, int Number, DateOnly StartDate, DateOnly EndDate, bool Closed, DateOnly LeagueEndDate, string TimeZone)
    {
        public DateOnly LastDay(TimeProvider clock) => StageDates.LastDayToPick(EndDate, LeagueEndDate, TimeZone, clock);
    }
}
