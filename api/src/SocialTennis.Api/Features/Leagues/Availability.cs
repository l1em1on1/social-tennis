using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>What reading and saving a Player's free days share.</summary>
internal static class Availability
{
    /// <summary>
    /// The League's current Stage, if <paramref name="playerId"/> is the User's own Player, in the League's Club, and
    /// in the League, or stands in a Game of that Stage not yet scored or marked not played (a Substitute's days count
    /// to its shared ones, wherever they come from); null otherwise, or before the start.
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

    /// <param name="LeagueEndDate">The League's last day.</param>
    /// <param name="TimeZone">The Club's, for today (ADR-0016).</param>
    public sealed record CurrentStage(
        Guid Id, int Number, DateOnly StartDate, DateOnly EndDate, bool Closed, DateOnly LeagueEndDate, string TimeZone)
    {
        /// <summary>The last day that can be ticked (<see cref="StageDates.LastDayToPick"/>).</summary>
        public DateOnly LastDay(TimeProvider clock) => StageDates.LastDayToPick(EndDate, LeagueEndDate, TimeZone, clock);
    }
}
