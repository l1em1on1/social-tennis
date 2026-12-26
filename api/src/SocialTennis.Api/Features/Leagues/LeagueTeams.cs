using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>
/// Where participants come and go with their Teams, except in a partner swap (<see cref="SwapPartner"/>). Call it under
/// the <see cref="LeagueEntryLock"/>. A singles or Foursomes participant has a Team of one; a doubles one is in a Team
/// of two, or unpaired.
/// </summary>
internal static class LeagueTeams
{
    public static void AddParticipant(
        TennisDbContext db, League league, Guid playerId, DateTimeOffset joinedAt, DateTimeOffset now)
    {
        var participant = new LeagueParticipant { LeagueId = league.Id, PlayerId = playerId, JoinedAt = joinedAt };
        if (LeagueFormat.Of(league.Type).PlayersPerTeam == 1)
        {
            var team = new Team { Id = Guid.NewGuid(), LeagueId = league.Id, CreatedAt = now };
            db.Teams.Add(team);
            participant.TeamId = team.Id;
        }
        db.LeagueParticipants.Add(participant);
    }

    /// <summary>A doubles partner goes back to the unpaired Players. False if they weren't in the League.</summary>
    public static async Task<bool> RemoveParticipantAsync(
        TennisDbContext db, Guid leagueId, Guid playerId, CancellationToken cancellationToken)
    {
        var participant = await db.LeagueParticipants
            .Where(p => p.LeagueId == leagueId && p.PlayerId == playerId)
            .Select(p => new { p.TeamId })
            .SingleOrDefaultAsync(cancellationToken);
        if (participant is null)
        {
            return false;
        }
        if (participant.TeamId is { } teamId)
        {
            await BreakUpAsync(db, leagueId, teamId, cancellationToken);
        }
        await db.LeagueParticipants
            .Where(p => p.LeagueId == leagueId && p.PlayerId == playerId)
            .ExecuteDeleteAsync(cancellationToken);
        return true;
    }

    /// <summary>
    /// Their TeamId is cleared first: the reference has no cascade, because a cascade would also clear the League's id,
    /// which is part of their key.
    /// </summary>
    public static async Task<bool> BreakUpAsync(
        TennisDbContext db, Guid leagueId, Guid teamId, CancellationToken cancellationToken)
    {
        await db.LeagueParticipants
            .Where(p => p.LeagueId == leagueId && p.TeamId == teamId)
            .ExecuteUpdateAsync(set => set.SetProperty(p => p.TeamId, (Guid?)null), cancellationToken);
        return await db.Teams
            .Where(t => t.LeagueId == leagueId && t.Id == teamId)
            .ExecuteDeleteAsync(cancellationToken) > 0;
    }

    /// <summary>
    /// One already in the League, unpaired, keeps their join time. Null when done, or a refusal with nothing changed.
    /// </summary>
    public static async Task<Microsoft.AspNetCore.Http.HttpResults.ProblemHttpResult?> EnterAsPairAsync(
        TennisDbContext db,
        League league,
        Guid playerId,
        Guid partnerId,
        DateTimeOffset joinedAt,
        DateTimeOffset now,
        CancellationToken cancellationToken)
    {
        var playerIds = new[] { playerId, partnerId };
        var already = await db.LeagueParticipants
            .Where(p => p.LeagueId == league.Id && playerIds.Contains(p.PlayerId))
            .ToListAsync(cancellationToken);
        if (already.Any(p => p.TeamId is not null))
        {
            return Refusals.Conflict(
                RefusalCode.AlreadyInATeam,
                title: "One of the pair already has a partner in this League.",
                detail: "Unpair them first. Or the Player who asked can take the request back and ask with someone else; rejecting it stops them asking again, though a Manager can still add them.");
        }

        var team = new Team { Id = Guid.NewGuid(), LeagueId = league.Id, CreatedAt = now };
        db.Teams.Add(team);
        foreach (var id in playerIds)
        {
            if (already.SingleOrDefault(p => p.PlayerId == id) is { } participant)
            {
                participant.TeamId = team.Id;
            }
            else
            {
                db.LeagueParticipants.Add(new LeagueParticipant
                {
                    LeagueId = league.Id,
                    PlayerId = id,
                    JoinedAt = joinedAt,
                    TeamId = team.Id,
                });
            }
        }
        return null;
    }

    public static Microsoft.AspNetCore.Http.HttpResults.ProblemHttpResult NotDoubles() =>
        Refusals.Conflict(
            RefusalCode.NotADoublesLeague,
            title: "Only a doubles League's Players have partners.",
            detail: "In a singles League each Player is a Team of one. In Foursomes partners change every Game, so nobody is paired.");
}
