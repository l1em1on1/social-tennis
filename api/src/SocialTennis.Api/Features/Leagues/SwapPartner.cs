using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Games;
using SocialTennis.Api.Features.Leagues.Contracts;
using SocialTennis.Api.Membership;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>
/// The same Team: its place, results and Standings stay, and Games already scored keep who played them. Its request to
/// leave is settled, and its requests from before are the old pair's, so its Players aren't shown them
/// (<see cref="Team.PartnerSwappedAt"/>).
/// </summary>
public static class SwapPartner
{
    public static async Task<Results<NoContent, NotFound, ValidationProblem, ProblemHttpResult>> HandleAsync(
        Guid leagueId,
        Guid teamId,
        SwapPartnerRequest request,
        ClaimsPrincipal user,
        TennisDbContext db,
        Notifier notifier,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        var email = await db.Players
            .Where(p => p.Id == request.NewPlayerId && p.User != null)
            .Select(p => p.User!.Email)
            .SingleOrDefaultAsync(cancellationToken);
        // The new partner's admission lock first, as deleting their User takes it, then the League's.
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        if (email is not null)
        {
            await ClubAdmission.TakeEmailLockAsync(db, email, cancellationToken);
        }

        await LeagueEntryLock.TakeAsync(db, leagueId, cancellationToken);
        await LeagueResultsLock.TakeAsync(db, leagueId, cancellationToken);
        var league = await db.Leagues.SingleOrDefaultAsync(l => l.Id == leagueId, cancellationToken);
        var team = await db.Teams.Include(t => t.Members).SingleOrDefaultAsync(t => t.Id == teamId && t.LeagueId == leagueId, cancellationToken);
        if (league is null || team is null || !await db.Players.AnyAsync(p => p.Id == request.NewPlayerId, cancellationToken))
        {
            return TypedResults.NotFound();
        }

        if (!LeagueFormat.Of(league.Type).HasPartners)
        {
            return PartnerSwaps.NotDoubles();
        }

        if (team.WithdrawnAt is not null)
        {
            return Withdrawals.AlreadyWithdrawn();
        }

        if (await Withdrawals.OpenStageWithAsync(db, leagueId, teamId, cancellationToken) is not { } stageId)
        {
            return Withdrawals.NotOnTheLadder();
        }

        var leaving = team.Members.SingleOrDefault(m => m.PlayerId == request.LeavingPlayerId);
        if (leaving is null)
        {
            return TypedResults.ValidationProblem(new Dictionary<string, string[]> { ["leavingPlayerId"] = ["This Player isn't in the Team."] });
        }

        if (team.Members.Any(m => m.PlayerId == request.NewPlayerId))
        {
            return TypedResults.ValidationProblem(new Dictionary<string, string[]> { ["newPlayerId"] = ["This Player is in the Team already."] });
        }

        var joining = await db.LeagueParticipants.SingleOrDefaultAsync(p => p.LeagueId == leagueId && p.PlayerId == request.NewPlayerId, cancellationToken);
        if (await CannotJoinAsync(db, league, request.NewPlayerId, joining, cancellationToken) is { } refusal)
        {
            return refusal;
        }

        // The Team's request to leave is the Player leaving's: swapping out their partner would settle it undecided.
        var open = await db.WithdrawalRequests
            .Where(r => r.TeamId == teamId && (r.Status == WithdrawalStatus.Pending || r.Status == WithdrawalStatus.PartnerLeaving))
            .ToListAsync(cancellationToken);
        if (open.FirstOrDefault(r => r.PlayerId != leaving.PlayerId) is { } others)
        {
            return others.Status == WithdrawalStatus.PartnerLeaving ? PartnerSwaps.AlreadyLeaving() : PartnerSwaps.NotTheAsker();
        }

        // The Team's Games still to play this Stage, those marked not played among them: they may be played after
        // all. The new partner can't already be in one, except as the sub for the Player leaving, whom they now
        // replace for good.
        var toPlay = await db.Games
            .Where(g => g.StageId == stageId && g.Score == null && g.Sides.Any(s => s.TeamId == teamId))
            .Select(g => g.Id)
            .ToListAsync(cancellationToken);
        if (await db.GameSubstitutes.AnyAsync(
                s => toPlay.Contains(s.GameId) && s.SubstitutePlayerId == request.NewPlayerId && s.ReplacedPlayerId != leaving.PlayerId,
                cancellationToken))
        {
            return Substitutions.AlreadyInGame();
        }

        var now = clock.GetUtcNow();
        var notNeeded = await RemoveStandInsAsync(db, toPlay, leaving.PlayerId, request.NewPlayerId, cancellationToken);
        await LeaveLeagueAsync(db, leaving, cancellationToken);
        if (joining is null)
        {
            db.LeagueParticipants.Add(new LeagueParticipant { LeagueId = leagueId, PlayerId = request.NewPlayerId, JoinedAt = now, TeamId = teamId });
        }
        else
        {
            joining.TeamId = teamId;
        }

        Settle(open, now, user.UserId());
        team.PartnerSwappedAt = now;
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        foreach (var news in notNeeded)
        {
            notifier.Raise(news, NotificationAudience.HoldersOf([news.SubstituteId], league.ClubId, user.UserId(), asManager: true));
        }

        return TypedResults.NoContent();
    }

    private static async Task<ProblemHttpResult?> CannotJoinAsync(
        TennisDbContext db, League league, Guid newPlayerId, LeagueParticipant? joining, CancellationToken cancellationToken)
    {
        if (!await LeagueEntry.IsClubMemberAsync(db, league.ClubId, newPlayerId, cancellationToken))
        {
            return LeagueEntry.NotAClubMember();
        }

        if (joining?.TeamId is not null)
        {
            return PartnerSwaps.InATeam();
        }

        return await LeagueEntry.IsInWaitingRequestAsync(db, league.Id, newPlayerId, cancellationToken) ? PartnerSwaps.InARequest() : null;
    }

    private static void Settle(List<WithdrawalRequest> open, DateTimeOffset now, Guid userId)
    {
        foreach (var request in open)
        {
            request.Status = WithdrawalStatus.PartnerSwapped;
            request.DecidedAt = now;
            request.DecidedByUserId = userId;
        }
    }

    /// <summary>
    /// A sub for the Player leaving goes: the new partner plays. They hear of it, unless the Game won't be played.
    /// </summary>
    private static async Task<List<SubstituteNotNeeded>> RemoveStandInsAsync(
        TennisDbContext db, List<Guid> toPlay, Guid leavingPlayerId, Guid newPlayerId, CancellationToken cancellationToken)
    {
        var standIns = db.GameSubstitutes.Where(s => toPlay.Contains(s.GameId) && s.ReplacedPlayerId == leavingPlayerId);
        var notNeeded = await standIns
            .Where(s => s.SubstitutePlayerId != newPlayerId)
            .Select(s => new SubstituteNotNeeded(s.GameId, s.SubstitutePlayerId))
            .ToListAsync(cancellationToken);
        await standIns.ExecuteDeleteAsync(cancellationToken);
        await Substitutions.TakeBackNewsAsync(
            db, toPlay, [newPlayerId, .. notNeeded.Select(n => n.SubstituteId)], cancellationToken);
        return notNeeded;
    }

    /// <summary>
    /// Their approved request to join and their free days go with them. The Games they played keep them, through the
    /// record kept with each Score, so they still see those Games (<see cref="GameAccess"/>).
    /// </summary>
    private static async Task LeaveLeagueAsync(TennisDbContext db, LeagueParticipant leaving, CancellationToken cancellationToken)
    {
        await LeagueEntry.ForgetEntryAsync(db, leaving.LeagueId, leaving.PlayerId, cancellationToken);
        await db.AvailableDays
            .Where(d => d.PlayerId == leaving.PlayerId && d.Stage.LeagueId == leaving.LeagueId)
            .ExecuteDeleteAsync(cancellationToken);
        db.LeagueParticipants.Remove(leaving);
    }
}
