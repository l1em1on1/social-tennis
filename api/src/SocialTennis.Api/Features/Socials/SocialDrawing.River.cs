using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Socials;

internal static partial class SocialDrawing
{
    /// <summary>
    /// Save the score first. A next round already worked out is worked out again only when the score changed a winner,
    /// so a manager's swaps in it stay otherwise. One with a score is left as it was played.
    /// </summary>
    public static async Task AdvanceRiverAsync(
        TennisDbContext db, SocialDraw draw, int round, bool winnerChanged, CancellationToken cancellationToken)
    {
        if (draw.Format != SocialFormat.UpAndDownTheRiver || round >= draw.Rounds)
        {
            return;
        }

        var week = db.SocialGames.Where(g => g.SocialId == draw.SocialId && g.Date == draw.Date);
        // In no order: RiverNext orders a round's games by court itself, and IsComplete compares the courts sorted.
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
        if (!IsComplete(draw, holders.Count, played[^1]))
        {
            return;
        }

        var shape = new DrawShape(draw.Format, draw.RiverStart, draw.Rounds, draw.DoublesCourts, draw.SinglesCourts, draw.Seed);
        var worked = SocialRounds.RiverNext(await EntrantsAsync(db, holders, cancellationToken), shape, played);
        db.SocialGames.AddRange(worked.Select(game => NewGame(draw.SocialId, draw.Date, round + 1, game.Court, game.Side1, game.Side2)));
        await db.SaveChangesAsync(cancellationToken);
    }

    /// <summary>On a week of singles only, its singles courts.</summary>
    public static int RiverCourts(SocialDraw draw) => draw.DoublesCourts > 0 ? draw.DoublesCourts : draw.SinglesCourts;

    /// <summary>The singles court beside the river is outside it.</summary>
    public static bool InTheRiver(SocialDraw draw, int court) =>
        draw.Format == SocialFormat.UpAndDownTheRiver && court <= RiverCourts(draw);

    private static PlayedGame PlayedOf(SocialGame game)
    {
        var (side1, side2) = game.Sides();
        return new PlayedGame(game.Court, side1, side2, game.Winner is 1 or 2 ? game.Winner : null);
    }

    /// <summary>
    /// One the next can come from: a winner on each court of the river, and every place in one game of it.
    /// </summary>
    private static bool IsComplete(SocialDraw draw, int places, IReadOnlyList<PlayedGame> round)
    {
        var courts = RiverCourts(draw);
        var river = round.Where(g => g.Court <= courts).ToList();
        var seated = round.SelectMany(g => g.Side1.Concat(g.Side2)).ToList();
        return river.Select(g => g.Court).Order().SequenceEqual(Enumerable.Range(1, courts))
            && river.All(g => g.Winner is 1 or 2)
            && seated.Count == places
            && seated.Distinct().Count() == places;
    }

    /// <summary>The winners go up a court, so a tie is settled on court.</summary>
    public const string LevelInTheRiver = "A river game can't end level: settle it on court, then put in the winning score.";
}
