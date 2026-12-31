using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Games;
using SocialTennis.Api.Features.Leagues.Contracts;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.Leagues;

public static class StageClose
{
    /// <summary>None in Foursomes: a Player leaving for good is replaced in their place instead.</summary>
    public static List<CloseWaitingTeam> Waiting(LeagueType type, List<CloseWaitingTeam> offLadder) =>
        LeagueFormat.Of(type).FixedDivisionSize is not null ? [] : offLadder;

    /// <summary>Complete for the League's Type, and not withdrawn.</summary>
    public static async Task<List<CloseWaitingTeam>> OffLadderAsync(
        TennisDbContext db, Guid leagueId, Guid stageId, LeagueType type, CancellationToken cancellationToken)
    {
        var size = LeagueFormat.Of(type).PlayersPerTeam;
        return await db.Teams
            .Where(t => t.LeagueId == leagueId && t.WithdrawnAt == null && t.Members.Count == size
                && !db.LadderPlaces.Any(p => p.StageId == stageId && p.TeamId == t.Id))
            .OrderBy(t => t.CreatedAt)
            .ThenBy(t => t.Id)
            .Select(t => new CloseWaitingTeam(
                t.Id,
                t.Members.OrderBy(m => m.JoinedAt).ThenBy(m => m.PlayerId).Select(m => new LadderPlayer(m.PlayerId, m.Player.Name)).ToList()))
            .ToListAsync(cancellationToken);
    }

    public static ProblemHttpResult AlreadyClosed() =>
        Refusals.Conflict(
            RefusalCode.StageClosed,
            title: "This League's last Stage has closed: the League has ended.");

    public static ProblemHttpResult QueueNotEmpty() =>
        Refusals.Conflict(
            RefusalCode.StageQueueNotEmpty,
            title: "Games with no score are holding the Stage up.",
            detail: "Record each one's score, or mark it not played, then close the Stage.");

    public static ProblemHttpResult ScoresQueried() =>
        Refusals.Conflict(
            RefusalCode.StageQueueNotEmpty,
            title: "Scores the two sides don't agree on are holding the Stage up.",
            detail: "Settle each one on its game's page, then close the Stage.");

    public static ProblemHttpResult StandingsChanged() =>
        Refusals.Conflict(
            RefusalCode.StandingsChanged,
            title: "The Standings have changed since the close screen loaded.",
            detail: "Something that ranks the Teams changed in the meantime, like a score or a move to another Division. Look at the close again.");

    public static ProblemHttpResult LeagueChanged() =>
        Refusals.Conflict(
            RefusalCode.LeagueChanged,
            title: "The Teams waiting for a place have changed since the close screen loaded.",
            detail: "Look at the close again.");

    /// <summary>
    /// As the Manager decided it. The close screen checks the replacements first, as this refuses them
    /// (web/src/components/stage-close-form.tsx, stage-close-sections.tsx): change one, change the other.
    /// </summary>
    public static async Task<CloseResult> CloseAsync(
        TennisDbContext db, Guid leagueId, CloseStageRequest decided, TimeProvider clock, CancellationToken cancellationToken)
    {
        await using var transaction = await LockAsync(db, leagueId, cancellationToken);
        if (await CurrentAsync(db, leagueId, cancellationToken) is not { } current)
        {
            return new CloseResult(CloseRefusal.NotFound);
        }

        if (current.Stage.ClosedAt is not null)
        {
            return new CloseResult(CloseRefusal.AlreadyClosed);
        }

        if (await StageLadder.BuildAsync(db, current.Stage.Id, clock.GetUtcNow(), cancellationToken) is not { } standings)
        {
            return new CloseResult(CloseRefusal.NotFound);
        }

        var (divisions, awaiting, _) = standings;
        if (HoldsUpAManager(awaiting) is { } heldUp)
        {
            return new CloseResult(heldUp);
        }

        return FollowsStandings(divisions, decided.Divisions)
            ? await CloseAsDecidedAsync(db, transaction, current, divisions, decided, clock, cancellationToken)
            : new CloseResult(CloseRefusal.StandingsChanged);
    }

    /// <summary>
    /// By the Standings alone, on the dates that follow. Whatever needs a Manager's decision is refused. The Stage is the
    /// one found due: a Manager may have closed it since.
    /// </summary>
    public static async Task<CloseResult> CloseAutomaticallyAsync(
        TennisDbContext db, Guid leagueId, Guid stageId, TimeProvider clock, CancellationToken cancellationToken)
    {
        await using var transaction = await LockAsync(db, leagueId, cancellationToken);
        if (await CurrentAsync(db, leagueId, cancellationToken) is not { } current)
        {
            return new CloseResult(CloseRefusal.NotFound);
        }

        if (current.Stage.Id != stageId || current.Stage.ClosedAt is not null)
        {
            return new CloseResult(CloseRefusal.AlreadyClosed);
        }

        if (await StageLadder.BuildAsync(db, stageId, clock.GetUtcNow(), cancellationToken) is not { } standings)
        {
            return new CloseResult(CloseRefusal.NotFound);
        }

        var (divisions, awaiting, _) = standings;
        if (HoldsUpTheRoll(awaiting) is { } heldUp)
        {
            return new CloseResult(heldUp);
        }

        var byStandings = new CloseStageRequest(
            [.. divisions.Select(d => (IReadOnlyList<Guid>)[.. d.Standings.Select(s => s.TeamId)])], [], current.Next?.Start, current.Next?.End);
        return await CloseAsDecidedAsync(db, transaction, current, divisions, byStandings, clock, cancellationToken);
    }

    /// <summary>Next is null when this Stage is the League's last.</summary>
    private sealed record Current(Guid LeagueId, LeagueType Type, DateOnly LeagueEnds, Stage Stage, (DateOnly Start, DateOnly End)? Next);

    private sealed record Opening(DateOnly StartDate, DateOnly EndDate, IReadOnlyList<IReadOnlyList<Guid>> Ladder);

    private static async Task<IDbContextTransaction> LockAsync(TennisDbContext db, Guid leagueId, CancellationToken cancellationToken)
    {
        var transaction = await LeagueEntryLock.BeginAsync(db, leagueId, cancellationToken);
        await LeagueResultsLock.TakeAsync(db, leagueId, cancellationToken);
        return transaction;
    }

    private static async Task<Current?> CurrentAsync(TennisDbContext db, Guid leagueId, CancellationToken cancellationToken)
    {
        var league = await db.Leagues
            .Where(l => l.Id == leagueId)
            .Select(l => new { l.Type, l.EndDate, l.StageLength })
            .SingleOrDefaultAsync(cancellationToken);
        var stage = await db.Stages
            .Where(s => s.LeagueId == leagueId)
            .OrderByDescending(s => s.Number)
            .FirstOrDefaultAsync(cancellationToken);
        return league is null || stage is null
            ? null
            : new Current(leagueId, league.Type, league.EndDate, stage, StageDates.Next(stage.EndDate, league.EndDate, league.StageLength));
    }

    /// <summary>Not a tie: the Manager's order settles it.</summary>
    private static CloseRefusal? HoldsUpAManager(LadderAwaiting awaiting) =>
        awaiting.UnscoredGameIds.Count > 0 ? CloseRefusal.QueueNotEmpty
        : awaiting.QueriedGameIds.Count > 0 ? CloseRefusal.ScoresQueried
        : awaiting.PartnersLeaving.Count > 0 ? CloseRefusal.PartnersLeaving
        : null;

    /// <summary>Not a queried Score: it counts as entered.</summary>
    private static CloseRefusal? HoldsUpTheRoll(LadderAwaiting awaiting) =>
        awaiting.UnscoredGameIds.Count > 0 ? CloseRefusal.QueueNotEmpty
        : awaiting.Ties.Count > 0 ? CloseRefusal.TiesOpen
        : awaiting.PartnersLeaving.Count > 0 ? CloseRefusal.PartnersLeaving
        : null;

    private static async Task<CloseResult> CloseAsDecidedAsync(
        TennisDbContext db,
        IDbContextTransaction transaction,
        Current current,
        IReadOnlyList<LadderDivision> divisions,
        CloseStageRequest decided,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        var (leagueId, type, leagueEnds, stage, next) = current;
        var joining = decided.Joining;
        var offLadder = next is null ? [] : await OffLadderAsync(db, leagueId, stage.Id, type, cancellationToken);
        var waiting = Waiting(type, offLadder);
        if (joining.Distinct().Count() != joining.Count
            || !joining.All(team => waiting.Any(w => w.TeamId == team)))
        {
            return new CloseResult(CloseRefusal.LeagueChanged);
        }

        var withdrawn = divisions.SelectMany(d => d.Competitors).Where(c => c.Withdrawn).Select(c => c.TeamId).ToHashSet();
        var given = decided.Replacements ?? [];
        // Checked before the map is built, which a Team named twice would throw on.
        if (!ReplacementsFit(given, withdrawn))
        {
            return InvalidReplacements(new FieldProblem(
                FieldErrorCode.ReplacementsDontFit,
                "Replace only a Team that has withdrawn, each once, and with a different Team each time."));
        }

        var replacing = given.ToDictionary(r => r.TeamId, r => r.ReplacementTeamId);

        if (next is not null && replacing.Values.Any(team => joining.Contains(team) || !offLadder.Any(c => c.TeamId == team)))
        {
            return new CloseResult(CloseRefusal.LeagueChanged);
        }

        if (DateErrors(stage.EndDate, leagueEnds, last: next is null, decided.NextStartDate, decided.NextEndDate) is { Count: > 0 } errors)
        {
            return new CloseResult(CloseRefusal.InvalidDates, errors);
        }

        Opening? opening = null;
        if (decided.NextStartDate is { } opensOn && decided.NextEndDate is { } endsOn)
        {
            var ladder = NextLadder(decided.Divisions, joining, withdrawn, replacing);
            if (Unfilled(ladder, withdrawn, replacing, type) is { } unfilled)
            {
                return InvalidReplacements(unfilled);
            }

            opening = new Opening(opensOn, endsOn, ladder);
        }

        // Every refusal is behind us: only now does anything change, so a refused close leaves the context as it found
        // it, whatever else is saved on it next.
        var opened = await CloseAndOpenAsync(db, leagueId, stage, type, opening, clock.GetUtcNow(), cancellationToken);
        await db.SaveChangesAsync(cancellationToken);
        var news = opened is null ? null : await StageNews.OfAsync(db, leagueId, opened.Id, cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return new CloseResult(CloseRefusal.None, Opened: news);
    }

    private static bool ReplacementsFit(IReadOnlyList<CloseReplacement> given, HashSet<Guid> withdrawn) =>
        given.DistinctBy(r => r.TeamId).Count() == given.Count
        && given.All(r => withdrawn.Contains(r.TeamId))
        && given.DistinctBy(r => r.ReplacementTeamId).Count() == given.Count;

    private static CloseResult InvalidReplacements(FieldProblem problem) =>
        new(CloseRefusal.InvalidReplacements, new Dictionary<string, FieldProblem> { ["replacements"] = problem });

    /// <summary>By wire name.</summary>
    private static Dictionary<string, FieldProblem> DateErrors(
        DateOnly stageEnds, DateOnly leagueEnds, bool last, DateOnly? nextStartDate, DateOnly? nextEndDate)
    {
        var errors = new Dictionary<string, FieldProblem>();
        if (last && nextStartDate is not null)
        {
            errors["nextStartDate"] = new FieldProblem(
                FieldErrorCode.LastStage, "This is the League's last Stage: closing it ends the League.");
        }
        else if (!last && nextStartDate is null)
        {
            errors["nextStartDate"] = new FieldProblem(FieldErrorCode.NextStageUndated, "Give the next Stage its dates.");
        }
        else if (nextStartDate is { } start && nextEndDate is { } end)
        {
            var earliest = stageEnds.AddDays(1);
            if (start < earliest)
            {
                errors["nextStartDate"] = new FieldProblem(
                    FieldErrorCode.NextStageTooSoon,
                    $"The next Stage starts after this one ends: on {MessageDate.Of(earliest)} or later.",
                    Date: earliest);
            }

            if (end > leagueEnds)
            {
                errors["nextEndDate"] = new FieldProblem(
                    FieldErrorCode.NextStageEndsAfterLeague, $"The League ends on {MessageDate.Of(leagueEnds)}.", Date: leagueEnds);
            }
        }

        return errors;
    }

    /// <summary>
    /// Who moves is worked out with the withdrawn Teams still in place, so their leaving moves nobody else.
    /// </summary>
    private static List<IReadOnlyList<Guid>> NextLadder(
        IReadOnlyList<IReadOnlyList<Guid>> order, IReadOnlyList<Guid> joining, HashSet<Guid> withdrawn, Dictionary<Guid, Guid> replacing) =>
        Relegation.Next(order, joining)
            .Select(division => (IReadOnlyList<Guid>)[
                .. division
                    .Where(team => !withdrawn.Contains(team) || replacing.ContainsKey(team))
                    .Select(team => replacing.TryGetValue(team, out var replacement) ? replacement : team),
            ])
            .ToList();

    private static FieldProblem? Unfilled(
        IReadOnlyList<IReadOnlyList<Guid>> ladder, HashSet<Guid> withdrawn, Dictionary<Guid, Guid> replacing, LeagueType type)
    {
        var missing = LeagueFormat.Of(type).FixedDivisionSize is not null && withdrawn.Any(team => !replacing.ContainsKey(team));
        var small = ladder.Select((division, index) => (division, index)).FirstOrDefault(d => d.division.Count < League.MinDivisionSize);
        if (missing)
        {
            return new FieldProblem(
                FieldErrorCode.FoursomesReplacementMissing,
                "A Foursomes Division is always 4: name a replacement for each Player who has withdrawn.");
        }

        if (small.division is null)
        {
            return null;
        }

        var number = small.index + 1;
        return small.division.Count == 0
            ? new FieldProblem(
                FieldErrorCode.DivisionLeftEmpty,
                $"Division {number} would be left with no Teams: name replacements for the Teams that have withdrawn.",
                Division: number)
            : new FieldProblem(
                FieldErrorCode.DivisionLeftWithOne,
                $"Division {number} would be left with one Team: name a replacement for a Team that has withdrawn.",
                Division: number);
    }

    /// <summary>Null when the League has ended.</summary>
    private static async Task<Stage?> CloseAndOpenAsync(
        TennisDbContext db, Guid leagueId, Stage stage, LeagueType type, Opening? opening, DateTimeOffset now, CancellationToken cancellationToken)
    {
        stage.ClosedAt = now;
        await ScoreConfirmations.TakeBackNewsOfStageAsync(db, stage.Id, cancellationToken);
        if (opening is not null)
        {
            var opened = new Stage
            {
                Id = Guid.NewGuid(),
                LeagueId = leagueId,
                Number = stage.Number + 1,
                StartDate = opening.StartDate,
                EndDate = opening.EndDate,
                OpenedAt = now,
            };
            db.Stages.Add(opened);
            StageLadder.Place(opened, leagueId, type, opening.Ladder);
            return opened;
        }

        // A request to withdraw, or to join, still waiting means nothing now, so it goes, as if taken back, rather
        // than wait on the Manager for good. Nobody is told.
        await db.WithdrawalRequests
            .Where(r => r.LeagueId == leagueId && r.Status == WithdrawalStatus.Pending)
            .ExecuteDeleteAsync(cancellationToken);
        await db.LeagueJoinRequests
            .Where(r => r.LeagueId == leagueId && r.Status == LeagueJoinRequestStatus.Pending)
            .ExecuteDeleteAsync(cancellationToken);
        return null;
    }

    /// <summary>Tied Teams may be in any order: the Manager's.</summary>
    private static bool FollowsStandings(IReadOnlyList<LadderDivision> divisions, IReadOnlyList<IReadOnlyList<Guid>> confirmed)
    {
        if (confirmed.Count != divisions.Count)
        {
            return false;
        }

        for (var index = 0; index < divisions.Count; index++)
        {
            var rankOf = divisions[index].Standings.ToDictionary(s => s.TeamId, s => s.Rank);
            var order = confirmed[index];
            if (order.Count != rankOf.Count || order.Distinct().Count() != order.Count || !order.All(rankOf.ContainsKey))
            {
                return false;
            }

            for (var place = 1; place < order.Count; place++)
            {
                if (rankOf[order[place]] < rankOf[order[place - 1]])
                {
                    return false;
                }
            }
        }

        return true;
    }
}

public enum CloseRefusal
{
    None,
    NotFound,
    AlreadyClosed,
    QueueNotEmpty,
    TiesOpen,
    StandingsChanged,
    LeagueChanged,
    InvalidDates,
    InvalidReplacements,
    PartnersLeaving,
    ScoresQueried,
}

/// <summary>Errors are by wire name: the dates' or the replacements'.</summary>
public sealed record CloseResult(CloseRefusal Refusal, Dictionary<string, FieldProblem>? Errors = null, StageNews? Opened = null);
