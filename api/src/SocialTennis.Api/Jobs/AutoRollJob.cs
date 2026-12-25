using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Leagues;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Jobs;

/// <summary>
/// Closes every auto-rolling League's Stage once its deadline has passed and
/// nothing waits on the Manager (ADR-0016, ADR-0019): its Standings
/// decide the moves, and the next Stage opens on its default dates, with no
/// Team added. A Stage with a Game nobody scored, a tie that decides who
/// moves, a doubles partner leaving at the close, or a withdrawn Team only a
/// replacement can fill stays open and held up: the Manager settles it and
/// closes it by hand.
/// </summary>
/// <remarks>
/// Idempotent: a Stage closes once, so running the job twice, or late, does
/// the same. It closes through <see cref="StageClose.CloseAsync"/>, as the
/// Manager's close does, under the same locks. A League whose close throws
/// doesn't stop the others (<see cref="JobItems"/>).
/// </remarks>
public sealed class AutoRollJob(TennisDbContext db, Notifier notifier, TimeProvider clock, ILogger<AutoRollJob> logger) : IJob
{
    public string Name => "auto-roll";

    public async Task RunAsync(CancellationToken cancellationToken)
    {
        // By id, so every run takes them in the same order.
        var candidates = await db.Leagues
            .Where(l => l.Structure == LeagueStructure.Divisional && l.StageRoll == StageRoll.Automatic)
            .OrderBy(l => l.Id)
            .Select(l => new Candidate(
                l.Id,
                l.EndDate,
                l.StageLength,
                l.Club.TimeZone,
                l.Stages.OrderByDescending(s => s.Number).Select(s => new CurrentStage(s.Id, s.EndDate, s.ClosedAt != null)).FirstOrDefault()))
            .ToListAsync(cancellationToken);

        var items = new JobItems(db, logger);
        var (closed, held) = (0, 0);
        foreach (var league in candidates)
        {
            await items.RunAsync(
                "League",
                league.Id,
                async () =>
                {
                    var rolled = await RollAsync(league, cancellationToken);
                    closed += rolled == Rolled.Closed ? 1 : 0;
                    held += rolled == Rolled.HeldUp ? 1 : 0;
                },
                cancellationToken);
        }

        logger.LogInformation("Rolled {Closed} Stages; {Held} held up, waiting on their Managers.", closed, held);
        items.ThrowIfAnyFailed();
    }

    private async Task<Rolled> RollAsync(Candidate league, CancellationToken cancellationToken)
    {
        if (league.Stage is not { Closed: false } stage || !StageDates.DeadlinePassed(stage.EndDate, league.TimeZone, clock))
        {
            return Rolled.NotDue;
        }

        var (divisions, awaiting, _) = await StageLadder.BuildAsync(db, stage.Id, cancellationToken);
        if (awaiting.UnscoredGameIds.Count > 0 || awaiting.Ties.Count > 0 || awaiting.PartnersLeaving.Count > 0)
        {
            return Rolled.HeldUp;
        }

        var next = StageDates.Next(stage.EndDate, league.EndDate, league.StageLength);
        var result = await StageClose.CloseAsync(
            db,
            league.Id,
            [.. divisions.Select(d => (IReadOnlyList<Guid>)[.. d.Standings.Select(s => s.TeamId)])],
            [],
            next?.Start,
            next?.End,
            clock,
            cancellationToken,
            ordersTies: false);
        if (result.Refusal == CloseRefusal.None)
        {
            result.Opened?.Raise(notifier, openedBy: null);
            return Rolled.Closed;
        }

        // A Score came in between, a Manager closed it first, or a withdrawn Team needs a replacement only a
        // Manager can name (always in Foursomes, or when its Division would fall under 2). The next run sees
        // how it stands.
        logger.LogInformation("League {LeagueId}'s Stage didn't roll: {Refusal}.", league.Id, result.Refusal);
        return Rolled.Refused;
    }

    private enum Rolled
    {
        NotDue,
        HeldUp,
        Closed,
        Refused,
    }

    private sealed record Candidate(Guid Id, DateOnly EndDate, StageLength StageLength, string TimeZone, CurrentStage? Stage);

    private sealed record CurrentStage(Guid Id, DateOnly EndDate, bool Closed);
}
