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
/// The League's Manager swaps a new partner into a doubles Team on the running ladder, in place of one of its Players.
/// It's the same Team: its place, results and Standings stay, and
/// Games already scored keep who played them. The Team's Games still to play are the new partner's, and a sub named
/// for the Player leaving in one of them goes. The Player who left leaves the League, with their free days.
/// </summary>
/// <remarks>
/// <list type="bullet">
/// <item>The new partner: an active member of the League's Club, in no Team of the League (an unpaired Player in it,
/// or someone not in it yet, who joins), and not in a request to join it.</item>
/// <item>The Team's request to leave, waiting or leaving at the close (<see cref="PartnerLeavesAtClose"/>), must be
/// the Player leaving's, and the swap settles it: <see cref="WithdrawalStatus.PartnerSwapped"/>. The Team's requests
/// from before the swap are the old pair's, and its Players aren't shown them (<see cref="Team.PartnerSwappedAt"/>).</item>
/// <item>Refusals: no such League or Team, or no such new partner: 404. 409 <c>not-doubles</c>,
/// <c>already-withdrawn</c>, <c>not-on-the-ladder</c>, <c>not-a-club-member</c>, <c>in-a-team</c>,
/// <c>in-a-request</c>, <c>not-the-asker</c> (the other Player asked to leave), <c>already-leaving</c> (the other
/// Player leaves at the close), or <c>already-in-game</c> when the new partner stands in against the Team, or for its
/// other Player, in a Game it has to play. 400 under <c>leavingPlayerId</c> for someone not in the Team, and under
/// <c>newPlayerId</c> for someone who is.</item>
/// <item>Locks: the new partner's admission lock, then the League's entry and results locks, as adding a Player to a
/// League takes them, so neither a deletion nor a Score crosses it.</item>
/// </list>
/// </remarks>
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

        if (!await LeagueEntry.IsClubMemberAsync(db, league.ClubId, request.NewPlayerId, cancellationToken))
        {
            return LeagueEntry.NotAClubMember();
        }

        var joining = await db.LeagueParticipants.SingleOrDefaultAsync(p => p.LeagueId == leagueId && p.PlayerId == request.NewPlayerId, cancellationToken);
        if (joining?.TeamId is not null)
        {
            return PartnerSwaps.InATeam();
        }

        if (await LeagueEntry.IsInWaitingRequestAsync(db, leagueId, request.NewPlayerId, cancellationToken))
        {
            return PartnerSwaps.InARequest();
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
        // A sub for the Player leaving goes: the new partner plays. They hear of it, unless the Game won't be played.
        var standIns = db.GameSubstitutes.Where(s => toPlay.Contains(s.GameId) && s.ReplacedPlayerId == leaving.PlayerId);
        var notNeeded = await standIns
            .Where(s => s.SubstitutePlayerId != request.NewPlayerId)
            .Select(s => new SubstituteNotNeeded(s.GameId, s.SubstitutePlayerId))
            .ToListAsync(cancellationToken);
        await standIns.ExecuteDeleteAsync(cancellationToken);
        await Substitutions.TakeBackNewsAsync(
            db, toPlay, [request.NewPlayerId, .. notNeeded.Select(n => n.SubstituteId)], cancellationToken);

        // The Player leaving leaves the League, with their approved request to join and their free
        // days in it. The Games they played keep them, through the record kept with each Score, so
        // they still see those Games (GameAccess).
        await db.LeagueJoinRequests
            .Where(r => r.LeagueId == leagueId && r.PlayerId == leaving.PlayerId && r.Status == LeagueJoinRequestStatus.Approved)
            .ExecuteDeleteAsync(cancellationToken);
        await db.AvailableDays
            .Where(d => d.PlayerId == leaving.PlayerId && d.Stage.LeagueId == leagueId)
            .ExecuteDeleteAsync(cancellationToken);
        db.LeagueParticipants.Remove(leaving);

        if (joining is null)
        {
            db.LeagueParticipants.Add(new LeagueParticipant { LeagueId = leagueId, PlayerId = request.NewPlayerId, JoinedAt = now, TeamId = teamId });
        }
        else
        {
            joining.TeamId = teamId;
        }

        foreach (var settled in open)
        {
            settled.Status = WithdrawalStatus.PartnerSwapped;
            settled.DecidedAt = now;
            settled.DecidedByUserId = user.UserId();
        }

        team.PartnerSwappedAt = now;
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        foreach (var news in notNeeded)
        {
            notifier.Raise(news, NotificationAudience.HoldersOf([news.SubstituteId], league.ClubId, user.UserId()));
        }

        return TypedResults.NoContent();
    }
}
