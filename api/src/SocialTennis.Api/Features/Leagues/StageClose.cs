using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Games;
using SocialTennis.Api.Features.Leagues.Contracts;

namespace SocialTennis.Api.Features.Leagues;

/// <summary>What closing a Stage reads, for its screen and for the close itself.</summary>
public static class StageClose
{
    /// <summary>
    /// Teams in the League but off the current ladder, complete for its Type
    /// (a doubles Team of two), which the Manager can add at close. None in
    /// Foursomes: nobody joins a running ladder. A
    /// Player leaving for good is replaced in their place instead.
    /// </summary>
    public static async Task<List<CloseWaitingTeam>> WaitingAsync(
        TennisDbContext db, Guid leagueId, Guid stageId, LeagueType type, CancellationToken cancellationToken) =>
        LeagueFormat.Of(type).FixedDivisionSize is not null ? [] : await OffLadderAsync(db, leagueId, stageId, type, cancellationToken);

    /// <summary>
    /// Teams in the League, complete for its Type and off the current ladder, that haven't withdrawn:
    /// those who can take a withdrawn Team's place at the close, in Foursomes too.
    /// </summary>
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
            .AsSplitQuery()
            .ToListAsync(cancellationToken);
    }

    public static ProblemHttpResult AlreadyClosed() =>
        Refusals.Conflict(
            RefusalCode.StageClosed,
            title: "This League's last Stage has closed: the League has ended.");

    /// <summary>ADR-0017's own example: a Stage can't close while anything waits on the Manager.</summary>
    public static ProblemHttpResult QueueNotEmpty() =>
        Refusals.Conflict(
            RefusalCode.StageQueueNotEmpty,
            title: "Games with no score are holding the Stage up.",
            detail: "Record each one's score, or mark it not played, then close the Stage.");

    public static ProblemHttpResult StandingsChanged() =>
        Refusals.Conflict(
            RefusalCode.StandingsChanged,
            title: "The Standings have changed since the close screen loaded.",
            detail: "A score was entered or changed in the meantime. Look at the close again.");

    public static ProblemHttpResult LeagueChanged() =>
        Refusals.Conflict(
            RefusalCode.LeagueChanged,
            title: "The Teams waiting for a place have changed since the close screen loaded.",
            detail: "Look at the close again.");

    /// <summary>
    /// Closes the League's current Stage with <paramref name="order"/>, every
    /// Division's final order as the Manager confirmed it (or, for auto-roll,
    /// its Standings), <paramref name="joining"/> Teams added at the bottom,
    /// and the next Stage's dates: what <see cref="CloseStage"/> describes,
    /// for the endpoint and the auto-roll job alike. The job passes
    /// <paramref name="ordersTies"/> false: a tie that decides who moves is the
    /// Manager's to order, so it refuses one, checked under the locks. The close
    /// screen checks the replacements first, as this refuses them (the web
    /// app's <c>stage-close-form.tsx</c>): change one, change the other.
    /// </summary>
    public static async Task<CloseResult> CloseAsync(
        TennisDbContext db,
        Guid leagueId,
        IReadOnlyList<IReadOnlyList<Guid>> order,
        IReadOnlyList<Guid> joining,
        DateOnly? nextStartDate,
        DateOnly? nextEndDate,
        TimeProvider clock,
        CancellationToken cancellationToken,
        bool ordersTies = true,
        IReadOnlyList<CloseReplacement>? replacements = null)
    {
        await using var transaction = await LeagueEntry.LockLeagueAsync(db, leagueId, cancellationToken);
        await GameScores.TakeResultsLockAsync(db, leagueId, cancellationToken);
        var league = await db.Leagues
            .Where(l => l.Id == leagueId)
            .Select(l => new { l.Type, l.EndDate, l.StageLength })
            .SingleOrDefaultAsync(cancellationToken);
        var stage = await db.Stages
            .Where(s => s.LeagueId == leagueId)
            .OrderByDescending(s => s.Number)
            .FirstOrDefaultAsync(cancellationToken);
        if (league is null || stage is null)
        {
            return new CloseResult(CloseRefusal.NotFound);
        }

        if (stage.ClosedAt is not null)
        {
            return new CloseResult(CloseRefusal.AlreadyClosed);
        }

        var (divisions, awaiting, _) = await StageLadder.BuildAsync(db, stage.Id, cancellationToken);
        if (HeldUpBy(awaiting, ordersTies) is { } heldUp)
        {
            return new CloseResult(heldUp);
        }

        if (!Follows(divisions, order, ordersTies))
        {
            return new CloseResult(CloseRefusal.StandingsChanged);
        }

        var next = StageDates.Next(stage.EndDate, league.EndDate, league.StageLength);
        var waiting = next is null ? [] : await WaitingAsync(db, leagueId, stage.Id, league.Type, cancellationToken);
        if (joining.Distinct().Count() != joining.Count
            || !joining.All(team => waiting.Any(w => w.TeamId == team)))
        {
            return new CloseResult(CloseRefusal.LeagueChanged);
        }

        // Withdrawn Teams leave the ladder, or a Team off it takes each one's place.
        var withdrawn = divisions.SelectMany(d => d.Competitors).Where(c => c.Withdrawn).Select(c => c.TeamId).ToHashSet();
        var given = replacements ?? [];
        // Checked before the map is built, which a Team named twice would throw on.
        if (!ReplacementsFit(given, withdrawn))
        {
            return InvalidReplacements("Replace only a Team that has withdrawn, each once, and with a different Team each time.");
        }

        var replacing = given.ToDictionary(r => r.TeamId, r => r.ReplacementTeamId);

        if (next is not null && replacing.Count > 0)
        {
            var candidates = await OffLadderAsync(db, leagueId, stage.Id, league.Type, cancellationToken);
            if (replacing.Values.Any(team => joining.Contains(team) || !candidates.Any(c => c.TeamId == team)))
            {
                return new CloseResult(CloseRefusal.LeagueChanged);
            }
        }

        if (DateErrors(stage.EndDate, league.EndDate, last: next is null, nextStartDate, nextEndDate) is { Count: > 0 } errors)
        {
            return new CloseResult(CloseRefusal.InvalidDates, errors);
        }

        Opening? opening = null;
        if (nextStartDate is { } opensOn && nextEndDate is { } endsOn)
        {
            var ladder = NextLadder(order, joining, withdrawn, replacing);
            if (Unfilled(ladder, withdrawn, replacing, league.Type) is { } unfilled)
            {
                return InvalidReplacements(unfilled);
            }

            opening = new Opening(opensOn, endsOn, ladder);
        }

        // Every refusal is behind us: only now does anything change, so a refused close leaves the context as it found
        // it, whatever else is saved on it next.
        await CloseAndOpenAsync(db, leagueId, stage, league.Type, opening, clock.GetUtcNow(), cancellationToken);
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return new CloseResult(CloseRefusal.None);
    }

    /// <summary>The next Stage: its dates, and its ladder's Divisions, each a list of Team ids top first.</summary>
    private sealed record Opening(DateOnly StartDate, DateOnly EndDate, IReadOnlyList<IReadOnlyList<Guid>> Ladder);

    /// <summary>
    /// What holds the close up, if anything: Games with no score; for the automatic close, a tie that decides a move;
    /// or a doubles partner who leaves at it, for whom the Manager names the new one, takes it back, or withdraws the
    /// Team first, which the automatic close waits for too.
    /// </summary>
    private static CloseRefusal? HeldUpBy(LadderAwaiting awaiting, bool ordersTies) =>
        awaiting.UnscoredGameIds.Count > 0 ? CloseRefusal.QueueNotEmpty
        : !ordersTies && awaiting.Ties.Count > 0 ? CloseRefusal.TiesOpen
        : awaiting.PartnersLeaving.Count > 0 ? CloseRefusal.PartnersLeaving
        : null;

    /// <summary>
    /// Whether the confirmed order may close the Stage. The automatic close orders no tie of its own: its order must
    /// be the Standings' exactly, as rebuilt under the locks, so a Players' mark changed since it read the ladder can't
    /// be passed over.
    /// </summary>
    private static bool Follows(IReadOnlyList<LadderDivision> divisions, IReadOnlyList<IReadOnlyList<Guid>> order, bool ordersTies) =>
        ordersTies
            ? FollowsStandings(divisions, order)
            : divisions.Count == order.Count && divisions.Select((d, i) => d.Standings.Select(s => s.TeamId).SequenceEqual(order[i])).All(same => same);

    /// <summary>Each replaces a Team that has withdrawn, each Team once, and with a different Team each time.</summary>
    private static bool ReplacementsFit(IReadOnlyList<CloseReplacement> given, HashSet<Guid> withdrawn) =>
        given.DistinctBy(r => r.TeamId).Count() == given.Count
        && given.All(r => withdrawn.Contains(r.TeamId))
        && given.DistinctBy(r => r.ReplacementTeamId).Count() == given.Count;

    private static CloseResult InvalidReplacements(string problem) =>
        new(CloseRefusal.InvalidReplacements, new Dictionary<string, string[]> { ["replacements"] = [problem] });

    /// <summary>The next Stage's dates' problems, by wire name.</summary>
    /// <param name="last">This is the League's last Stage.</param>
    private static Dictionary<string, string[]> DateErrors(
        DateOnly stageEnds, DateOnly leagueEnds, bool last, DateOnly? nextStartDate, DateOnly? nextEndDate)
    {
        var errors = new Dictionary<string, string[]>();
        if (last && nextStartDate is not null)
        {
            errors["nextStartDate"] = ["This is the League's last Stage: closing it ends the League."];
        }
        else if (!last && nextStartDate is null)
        {
            errors["nextStartDate"] = ["Give the next Stage its dates."];
        }
        else if (nextStartDate is { } start && nextEndDate is { } end)
        {
            if (start <= stageEnds)
            {
                errors["nextStartDate"] = [$"The next Stage starts after this one ends: on {stageEnds.AddDays(1).ToString("d MMM yyyy", System.Globalization.CultureInfo.InvariantCulture)} or later."];
            }

            if (end > leagueEnds)
            {
                errors["nextEndDate"] = [$"The League ends on {leagueEnds.ToString("d MMM yyyy", System.Globalization.CultureInfo.InvariantCulture)}."];
            }
        }

        return errors;
    }

    /// <summary>
    /// The next Stage's ladder. Who moves is worked out with the withdrawn Teams still in place, so their leaving moves
    /// nobody else; then each one's landing place goes to its replacement, or goes.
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

    /// <summary>Why the next ladder can't open with the replacements given, if it can't.</summary>
    private static string? Unfilled(
        IReadOnlyList<IReadOnlyList<Guid>> ladder, HashSet<Guid> withdrawn, Dictionary<Guid, Guid> replacing, LeagueType type)
    {
        var missing = LeagueFormat.Of(type).FixedDivisionSize is not null && withdrawn.Any(team => !replacing.ContainsKey(team));
        var small = ladder.Select((division, index) => (division, index)).FirstOrDefault(d => d.division.Count < League.MinDivisionSize);
        return missing
            ? "A Foursomes Division is always 4: name a replacement for each Player who has withdrawn."
            : small.division is null
                ? null
                : small.division.Count == 0
                    ? $"Division {small.index + 1} would be left with no Teams: name replacements for the Teams that have withdrawn."
                    : $"Division {small.index + 1} would be left with one Team: name a replacement for a Team that has withdrawn.";
    }

    /// <summary>Closes the Stage, and opens the next if there's one; with none, the League has ended.</summary>
    private static async Task CloseAndOpenAsync(
        TennisDbContext db, Guid leagueId, Stage stage, LeagueType type, Opening? opening, DateTimeOffset now, CancellationToken cancellationToken)
    {
        stage.ClosedAt = now;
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
        }
        else
        {
            // A request to withdraw still waiting means nothing now, so it goes, as if taken back, rather than wait on
            // the Manager for good.
            await db.WithdrawalRequests
                .Where(r => r.LeagueId == leagueId && r.Status == WithdrawalStatus.Pending)
                .ExecuteDeleteAsync(cancellationToken);
        }
    }

    /// <summary>
    /// Whether the confirmed order is every Division's Teams, and still follows
    /// its Standings: no Team after one ranked below it. Tied Teams may be in
    /// any order: the Manager's.
    /// </summary>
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

/// <summary>Why a close was refused, if it was (<see cref="StageClose.CloseAsync"/>).</summary>
public enum CloseRefusal
{
    None,
    NotFound,
    AlreadyClosed,
    QueueNotEmpty,
    /// <summary>A tie decides who moves, and the auto-roll job doesn't order ties.</summary>
    TiesOpen,
    StandingsChanged,
    LeagueChanged,
    InvalidDates,
    /// <summary>A replacement for a withdrawn Team that doesn't fit.</summary>
    InvalidReplacements,
    /// <summary>A doubles partner leaves at this close, and the Manager hasn't named the new one yet.</summary>
    PartnersLeaving,
}

/// <summary>A close's outcome: refused or not, and the dates' problems by wire name.</summary>
public sealed record CloseResult(CloseRefusal Refusal, Dictionary<string, string[]>? Errors = null);
