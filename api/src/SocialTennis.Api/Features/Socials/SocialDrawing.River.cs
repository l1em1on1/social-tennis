using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Socials;

/// <summary>Up and down the river: a round worked out from the one before.</summary>
internal static partial class SocialDrawing
{
    /// <summary>
    /// Up and down the river, after a score in a round, already saved: once every court of the river has a
    /// winner, and every place a game, the next round is worked out from them (<see cref="SocialRounds.RiverNext"/>).
    /// A next round with a score is left as it was played. One already worked out is worked out again only when the
    /// score changed a winner (<paramref name="winnerChanged"/>), so a manager's swaps in it stay otherwise; and goes if
    /// the round is no longer whole (a game added in place of two).
    /// </summary>
    public static async Task AdvanceRiverAsync(
        TennisDbContext db, SocialDraw draw, int round, bool winnerChanged, CancellationToken cancellationToken)
    {
        if (draw.Format != SocialFormat.UpAndDownTheRiver || round >= draw.Rounds)
        {
            return;
        }

        var week = db.SocialGames.Where(g => g.SocialId == draw.SocialId && g.Date == draw.Date);
        // In no order: RiverNext orders a round's games by court itself, and Whole compares the courts sorted.
        var games = await week.AsNoTracking().Where(g => g.Round <= round + 1).ToListAsync(cancellationToken);
        var next = games.Where(g => g.Round == round + 1).ToList();
        if (next.Any(g => g.Scored) || (next.Count > 0 && !winnerChanged))
        {
            return;
        }

        var holders = await db.SocialDrawPlaces.AsNoTracking()
            .Where(p => p.SocialId == draw.SocialId && p.Date == draw.Date)
            .OrderBy(p => p.Place)
            .Select(p => p.EntryId)
            .ToListAsync(cancellationToken);
        var played = Enumerable.Range(1, round)
            .Select(r => (IReadOnlyList<PlayedGame>)[.. games.Where(g => g.Round == r).Select(PlayedOf)])
            .ToList();
        await week.Where(g => g.Round == round + 1).ExecuteDeleteAsync(cancellationToken);
        if (!Whole(draw, holders.Count, played[^1]))
        {
            return;
        }

        var shape = new DrawShape(draw.Format, draw.RiverStart, draw.Rounds, draw.DoublesCourts, draw.SinglesCourts, draw.Seed);
        var worked = SocialRounds.RiverNext(await EntrantsAsync(db, holders, cancellationToken), shape, played);
        db.SocialGames.AddRange(worked.Select(game => NewGame(draw.SocialId, draw.Date, round + 1, game.Court, game.Side1, game.Side2)));
        await db.SaveChangesAsync(cancellationToken);
    }

    /// <summary>The river's courts: its doubles courts, or on a week of singles only, its singles courts.</summary>
    public static int RiverCourts(SocialDraw draw) => draw.DoublesCourts > 0 ? draw.DoublesCourts : draw.SinglesCourts;

    /// <summary>Whether a game is on a court of the river, and not the singles court beside it.</summary>
    public static bool InTheRiver(SocialDraw draw, int court) =>
        draw.Format == SocialFormat.UpAndDownTheRiver && court <= RiverCourts(draw);

    private static PlayedGame PlayedOf(SocialGame game)
    {
        var (side1, side2) = game.Sides();
        return new PlayedGame(game.Court, side1, side2, game.Winner is 1 or 2 ? game.Winner : null);
    }

    /// <summary>A round the next can come from: a winner on each court of the river, and every place in one game of it.</summary>
    private static bool Whole(SocialDraw draw, int places, IReadOnlyList<PlayedGame> round)
    {
        var courts = RiverCourts(draw);
        var river = round.Where(g => g.Court <= courts).ToList();
        var seated = round.SelectMany(g => g.Side1.Concat(g.Side2)).ToList();
        return river.Select(g => g.Court).Order().SequenceEqual(Enumerable.Range(1, courts))
            && river.All(g => g.Winner is 1 or 2)
            && seated.Count == places
            && seated.Distinct().Count() == places;
    }

    /// <summary>A level score on a court of the river: the winners go up a court, so a tie is settled on court.</summary>
    public const string LevelInTheRiver = "A river game can't end level: settle it on court, then put in the winning score.";
}
