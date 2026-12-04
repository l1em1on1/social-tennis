namespace SocialTennis.Api.Domain;

/// <summary>One name to draw, in list order: its strength, and whether it said "Happy to play singles".</summary>
/// <param name="Rating">A Player's Rating, or a guest's.</param>
/// <param name="Level">A Player's Level, 5 the strongest; none for a guest, or a Player without one.</param>
public sealed record DrawEntrant(int Rating, int? Level, bool HappyToPlaySingles);

/// <summary>What a week's draw is made of (#16): its format, its rounds, and the courts its places fill.</summary>
/// <param name="RiverStart">How the river's round 1 is drawn; ignored for the other formats.</param>
/// <param name="DoublesCourts">Courts of four. None for a week of singles only.</param>
/// <param name="SinglesCourts">Courts of two: every court on a week of singles only, else at most one, for two left over.</param>
/// <param name="Seed">What a river drawn at random is shuffled with: the same seed, the same draw.</param>
public sealed record DrawShape(SocialFormat Format, RiverStart? RiverStart, int Rounds, int DoublesCourts, int SinglesCourts, int Seed);

/// <summary>One game of a round: its court, and each side's places, numbered from 1 at the top of the list.</summary>
public sealed record DrawnGame(int Court, IReadOnlyList<int> Side1, IReadOnlyList<int> Side2);

public sealed record DrawnRound(int Round, IReadOnlyList<DrawnGame> Games);

/// <summary>A game played in the river (#16, PR 7): its court, each side's places, and the side that won, 1 or 2.</summary>
/// <param name="Winner">None for a game with no score, or a level one: the singles court outside the river may have either.</param>
public sealed record PlayedGame(int Court, IReadOnlyList<int> Side1, IReadOnlyList<int> Side2, int? Winner);

/// <summary>
/// Makes a week's rounds from its places (#16, ADR-0038): pure, and the same names in the same order always give the
/// same rounds. Nobody sits out: everyone placed plays every round.
/// </summary>
/// <remarks>
/// <list type="bullet">
/// <item><b>Strength</b> is Rating, then Level (5 the strongest, none the weakest), then the place on the list. Its
/// steps: names with the same Rating and Level are on the same step, as strong as each other, and the next strength
/// down is one step lower, so the list only says who comes first on a step.</item>
/// <item><b>Even games first.</b> A game is even when its sides, their steps added up, are no more than two apart: the
/// best and the weakest of four in a row against the two in the middle always is. The draw keeps every game even if it
/// can, then repeats partners and opponents as little as it can (a partner counting twice an opponent), then makes
/// the games as even as it can.</item>
/// <item><b>Round 1 is by level</b> in every format: courts of four from the strongest down, court 1 the best, each the
/// best and the weakest against the two in the middle. A river drawn at random shuffles instead.</item>
/// <item><b>Full redraw</b> makes each later round afresh, by that rule, starting from round 1's courts and swapping
/// names two at a time while a swap makes it better.</item>
/// <item><b>Neighbouring courts</b> does the same, keeping everyone on a court with names near their level: their
/// places in the strength order no more than five apart (three on a court of two), names as strong as each other
/// taking the places nearest the rest of the court, one each. So players shift between neighbouring courts.</item>
/// <item><b>Up and down the river</b> draws round 1 only. Each round after comes from the scores of the one before
/// (<see cref="RiverNext"/>): winners go up a court, losers go down, and pairs split.</item>
/// <item><b>A singles court</b> beside doubles goes in turns to everyone placed who ticked "Happy to play singles",
/// wherever they are on the list, the fewest turns first, then someone new, then the closest in strength; when it isn't
/// their turn they play doubles (the owner, 2026-12-03, #120). In the river it's a court of its own, outside the river:
/// each round's goes by the same rule, and those coming off it take the river places of those going on. A week of
/// singles only is all courts of two, by the format's rule.</item>
/// </list>
/// </remarks>
public static class SocialRounds
{
    public static IReadOnlyList<DrawnRound> Draw(IReadOnlyList<DrawEntrant> entrants, DrawShape shape) => new Drawing(entrants, shape).Rounds();

    /// <summary>
    /// The river's next round (#16, PR 7), from the rounds played so far, the last of them with a winner on every court
    /// of the river.
    /// </summary>
    /// <remarks>
    /// <list type="bullet">
    /// <item><b>Winners go up a court, losers go down:</b> court 1's winners stay, and so do the bottom court's losers. So
    /// each court has two pairs: court 1 its winners and court 2's; a court in the middle the losers from above and the
    /// winners from below; the bottom court the losers from above and its own. With one court, its winners and losers
    /// stay. A week of singles only moves one a side the same way.</item>
    /// <item><b>Pairs split:</b> each new side is one from each pair, the way that repeats the fewest partners, then by
    /// the draw's rule (even games, then the fewest repeats), then the first way.</item>
    /// <item><b>The singles court beside doubles</b> is outside the river: its next pair is by the turns rule, from
    /// everyone who ticked. Those coming off it take the river places of those going on, the stronger the higher court.
    /// With fewer than two who ticked holding places now, the two on it stay.</item>
    /// </list>
    /// </remarks>
    /// <param name="entrants">Who holds each place now, place 1 first: an empty place is the weakest, and didn't tick.</param>
    /// <param name="played">Each round played, first first, as its games are now (a manager's swaps included).</param>
    public static IReadOnlyList<DrawnGame> RiverNext(IReadOnlyList<DrawEntrant> entrants, DrawShape shape, IReadOnlyList<IReadOnlyList<PlayedGame>> played) =>
        new Drawing(entrants, shape).RiverNext(played);

    private sealed class Drawing
    {
        /// <summary>How far apart, in steps of strength added up, two sides may be and still be even.</summary>
        private const int EvenMargin = 2;

        /// <summary>
        /// A round's cost, compared in this order: how far its games are past even, then its repeats, then how far
        /// apart its sides are. A round has at most 30 courts and a week at most 287 rounds, so no part reaches the next.
        /// </summary>
        private const long PastEven = 1_000_000_000_000;

        private const long Repeated = 1_000_000;

        /// <summary>Enough for the largest week to settle; each pass only ever lowers the cost.</summary>
        private const int MaxPasses = 50;

        /// <summary>
        /// How often a round is shaken up and settled again: a few hundred times for a court or three, once for 30,
        /// since settling costs about the cube of the names.
        /// </summary>
        private const int ShakeWork = 3_000_000;

        private const int MinShakes = 1;

        private const int MaxShakes = 300;

        /// <summary>The shakes' fixed seed, the round added: the same list always gives the same draw, whatever the week.</summary>
        private const ulong ShakeSeed = 0x5EED;

        private readonly IReadOnlyList<DrawEntrant> entrants;
        private readonly DrawShape shape;
        private readonly int count;

        /// <summary>The names, strongest first: by Rating, then Level, then the list.</summary>
        private readonly int[] order;

        /// <summary>Each name's place in <see cref="order"/>.</summary>
        private readonly int[] position;

        /// <summary>Each name's step of strength, 0 the strongest: names of the same Rating and Level share one.</summary>
        private readonly int[] step;

        /// <summary>The first and last <see cref="position"/> of the names as strong as each one.</summary>
        private readonly int[] equalFrom;

        private readonly int[] equalTo;

        private readonly int[,] partners;
        private readonly int[,] opponents;
        private readonly int[] singlesTurns;

        public Drawing(IReadOnlyList<DrawEntrant> entrants, DrawShape shape)
        {
            if (shape.Rounds < 1 || shape.DoublesCourts < 0 || shape.SinglesCourts < 0
                || (shape.DoublesCourts > 0 && shape.SinglesCourts > 1)
                || entrants.Count != (shape.DoublesCourts * 4) + (shape.SinglesCourts * 2)
                || entrants.Count < 2)
            {
                throw new ArgumentException("The names don't fill the courts.", nameof(shape));
            }

            this.entrants = entrants;
            this.shape = shape;
            count = entrants.Count;
            order = [.. Enumerable.Range(0, count)
                .OrderByDescending(i => entrants[i].Rating)
                .ThenByDescending(i => entrants[i].Level ?? 0)
                .ThenBy(i => i)];
            position = new int[count];
            step = new int[count];
            equalFrom = new int[count];
            equalTo = new int[count];
            for (var (from, rank) = (0, 0); from < count; rank++)
            {
                var to = from;
                while (to + 1 < count && Strength(order[to + 1]) == Strength(order[from]))
                {
                    to++;
                }

                for (var p = from; p <= to; p++)
                {
                    position[order[p]] = p;
                    step[order[p]] = rank;
                    equalFrom[order[p]] = from;
                    equalTo[order[p]] = to;
                }

                from = to + 1;
            }

            partners = new int[count, count];
            opponents = new int[count, count];
            singlesTurns = new int[count];
        }

        private bool AllSingles => shape.DoublesCourts == 0;

        private int CourtSize => AllSingles ? 2 : 4;

        public List<DrawnRound> Rounds()
        {
            if (shape.Format == SocialFormat.UpAndDownTheRiver)
            {
                return [new DrawnRound(1, River())];
            }

            var rounds = new List<DrawnRound>();
            for (var round = 1; round <= shape.Rounds; round++)
            {
                var singles = !AllSingles && shape.SinglesCourts == 1 ? SinglesTurn() : [];
                var seats = ByLevel([.. order.Where(i => !singles.Contains(i))]);
                // Round 1 is by level, and always even: four in a row are at most a step apart each.
                if (round > 1)
                {
                    Improve(seats, shape.Format == SocialFormat.NeighbouringCourts, round);
                }

                var games = Games(seats, byStrength: true);
                if (singles.Length == 2)
                {
                    games.Add(new DrawnGame(games.Count + 1, [Place(singles[0])], [Place(singles[1])]));
                }

                Record(games);
                rounds.Add(new DrawnRound(round, games));
            }

            return rounds;
        }

        /// <summary>
        /// The river's round 1: by level, best on court 1, or shuffled. A singles court beside doubles goes to two who
        /// ticked it, as a first turn does in the other formats: they play on a court of their own, outside the river.
        /// Who takes it in the rounds after comes with those rounds, from scores (<see cref="RiverNext"/>).
        /// </summary>
        private List<DrawnGame> River()
        {
            var aside = !AllSingles && shape.SinglesCourts == 1 ? SinglesTurn() : [];
            var river = Enumerable.Range(0, count).Where(i => !aside.Contains(i)).ToList();
            List<DrawnGame> games;
            if (shape.RiverStart == RiverStart.AtRandom)
            {
                Shuffle(river, shape.Seed);
                var seats = new List<int>();
                foreach (var court in river.Chunk(CourtSize))
                {
                    seats.AddRange(EvenSides([.. court.OrderBy(i => position[i])]));
                }

                games = Games([.. seats], byStrength: false);
            }
            else
            {
                games = Games(ByLevel([.. river.OrderBy(i => position[i])]), byStrength: true);
            }

            if (aside.Length == 2)
            {
                games.Add(new DrawnGame(games.Count + 1, [Place(aside[0])], [Place(aside[1])]));
            }

            return games;
        }

        /// <summary>The river's next round, from the rounds played: see <see cref="SocialRounds.RiverNext"/>.</summary>
        public List<DrawnGame> RiverNext(IReadOnlyList<IReadOnlyList<PlayedGame>> played)
        {
            var asideCourt = !AllSingles && shape.SinglesCourts == 1;
            foreach (var round in played)
            {
                Record(round.Select(g => new DrawnGame(g.Court, g.Side1, g.Side2)));
                if (asideCourt)
                {
                    foreach (var place in round.Where(g => g.Side1.Count == 1).SelectMany(g => g.Side1.Concat(g.Side2)))
                    {
                        singlesTurns[place - 1]++;
                    }
                }
            }

            var last = played.Count > 0 ? played[^1] : throw new ArgumentException("No round has been played.", nameof(played));
            var river = last.Where(g => AllSingles || g.Side1.Count == 2).OrderBy(g => g.Court).ToList();
            var courts = AllSingles ? shape.SinglesCourts : shape.DoublesCourts;
            if (river.Count != courts || river.Any(g => g.Winner is not (1 or 2)))
            {
                throw new ArgumentException("Every court of the river needs a winner.", nameof(played));
            }

            int[] Side(PlayedGame game, bool won) => [.. ((game.Winner == 1) == won ? game.Side1 : game.Side2).Select(p => p - 1)];
            var winners = river.Select(g => Side(g, won: true)).ToList();
            var losers = river.Select(g => Side(g, won: false)).ToList();

            // Each court's two pairs: the one from above (or court 1's winners), and the one from below (or the bottom
            // court's losers).
            var arrivals = new List<(int[] Upper, int[] Lower)>();
            for (var c = 0; c < courts; c++)
            {
                var upper = c == 0 ? winners[0] : losers[c - 1];
                var lower = courts == 1 ? losers[0] : c == 0 ? winners[1] : c == courts - 1 ? losers[c] : winners[c + 1];
                arrivals.Add((upper, lower));
            }

            int[] singles = [];
            if (asideCourt)
            {
                var on = last.Where(g => g.Side1.Count == 1).SelectMany(g => g.Side1.Concat(g.Side2)).Select(p => p - 1).ToArray();
                if (on.Length != 2)
                {
                    throw new ArgumentException("The singles court beside the river needs its two.", nameof(played));
                }

                singles = order.Count(i => entrants[i].HappyToPlaySingles) >= 2 ? SinglesTurn() : on;
                // Those coming off it take the river places of those going on, the stronger the higher court.
                var coming = new Queue<int>(on.Where(i => !singles.Contains(i)).OrderBy(i => position[i]));
                foreach (var side in arrivals.SelectMany(a => new[] { a.Upper, a.Lower }))
                {
                    for (var s = 0; s < side.Length; s++)
                    {
                        if (singles.Contains(side[s]))
                        {
                            side[s] = coming.Dequeue();
                        }
                    }
                }
            }

            var games = new List<DrawnGame>();
            for (var c = 0; c < courts; c++)
            {
                var (upper, lower) = arrivals[c];
                if (AllSingles)
                {
                    games.Add(Game(c + 1, [upper[0], lower[0]]));
                    continue;
                }

                // Pairs split: each side one from each pair, the way that repeats the fewest partners, then by the
                // draw's own rule, then the first way.
                int[] one = [upper[0], lower[0], upper[1], lower[1]];
                int[] other = [upper[0], lower[1], upper[1], lower[0]];
                (int, long) Key(int[] seats) => (partners[seats[0], seats[1]] + partners[seats[2], seats[3]], Cost(seats, 0));
                games.Add(Game(c + 1, Key(other).CompareTo(Key(one)) < 0 ? other : one));
            }

            if (singles.Length == 2)
            {
                games.Add(Game(courts + 1, singles));
            }

            return games;
        }

        /// <summary>A game on a court from its seats, half a side: each side strongest first, the side with the strongest first.</summary>
        private DrawnGame Game(int court, int[] seats)
        {
            var sides = seats.Chunk(seats.Length / 2)
                .Select(side => side.OrderBy(i => position[i]).ToArray())
                .OrderBy(side => position[side[0]])
                .ToArray();
            return new DrawnGame(court, [.. sides[0].Select(Place)], [.. sides[1].Select(Place)]);
        }

        /// <summary>Courts from the strongest down, in seats: a court's first two seats are a side, its last two the other.</summary>
        private int[] ByLevel(int[] strongestFirst) => [.. strongestFirst.Chunk(CourtSize).SelectMany(EvenSides)];

        /// <summary>A court of four, strongest first, as the best and the weakest against the two in the middle.</summary>
        private static int[] EvenSides(int[] court) => court.Length == 4 ? [court[0], court[3], court[1], court[2]] : court;

        /// <summary>
        /// Makes a round better, by its cost: swaps names two at a time, any two seats, keeping each swap that lowers
        /// it, until none does. Then, so as not to stop at the first arrangement no single swap improves, it shakes the
        /// round up with three swaps drawn from a fixed seed, settles it again, and keeps the best it has seen, up to a
        /// few hundred times. In neighbouring courts every swap keeps both courts' names near each other's level.
        /// </summary>
        private void Improve(int[] seats, bool neighbouring, int round)
        {
            var size = CourtSize;
            var costs = Costs(seats);
            Settle(seats, costs, neighbouring);
            if (seats.Length <= 2)
            {
                return;
            }

            var best = (int[])seats.Clone();
            var bestCost = costs.Sum();
            var current = (int[])seats.Clone();
            var currentCost = bestCost;
            var random = new SplitMix64(ShakeSeed + (ulong)round);
            var shakes = Math.Clamp(ShakeWork / (seats.Length * seats.Length * seats.Length), MinShakes, MaxShakes);
            for (var shake = 0; shake < shakes; shake++)
            {
                var trial = (int[])current.Clone();
                for (var moved = 0; moved < 3;)
                {
                    var (i, j) = (random.Below(trial.Length), random.Below(trial.Length));
                    if (i / size == j / size && (size == 2 || (i % size) / 2 == (j % size) / 2))
                    {
                        continue;
                    }

                    (trial[i], trial[j]) = (trial[j], trial[i]);
                    if (neighbouring && (!Near(trial, i / size) || !Near(trial, j / size)))
                    {
                        (trial[i], trial[j]) = (trial[j], trial[i]);
                    }

                    moved++;
                }

                var trialCosts = Costs(trial);
                Settle(trial, trialCosts, neighbouring);
                var cost = trialCosts.Sum();
                if (cost <= currentCost)
                {
                    (current, currentCost) = (trial, cost);
                }

                if (cost < bestCost)
                {
                    (best, bestCost) = ((int[])trial.Clone(), cost);
                }
            }

            Array.Copy(best, seats, seats.Length);
        }

        private long[] Costs(int[] seats) => [.. Enumerable.Range(0, seats.Length / CourtSize).Select(c => Cost(seats, c))];

        /// <summary>Swaps names two at a time, any two seats, keeping each swap that lowers the round's cost, until none does.</summary>
        private void Settle(int[] seats, long[] costs, bool neighbouring)
        {
            var size = CourtSize;
            for (var pass = 0; pass < MaxPasses; pass++)
            {
                var better = false;
                for (var i = 0; i < seats.Length; i++)
                {
                    for (var j = i + 1; j < seats.Length; j++)
                    {
                        var (ci, cj) = (i / size, j / size);
                        // A swap on one side, or on a court of two, changes nothing.
                        if (ci == cj && (size == 2 || (i % size) / 2 == (j % size) / 2))
                        {
                            continue;
                        }

                        (seats[i], seats[j]) = (seats[j], seats[i]);
                        if (neighbouring && (!Near(seats, ci) || !Near(seats, cj)))
                        {
                            (seats[i], seats[j]) = (seats[j], seats[i]);
                            continue;
                        }

                        var before = costs[ci] + (ci == cj ? 0 : costs[cj]);
                        var (afterI, afterJ) = (Cost(seats, ci), ci == cj ? 0 : Cost(seats, cj));
                        if (afterI + afterJ < before)
                        {
                            costs[ci] = afterI;
                            if (ci != cj)
                            {
                                costs[cj] = afterJ;
                            }

                            better = true;
                        }
                        else
                        {
                            (seats[i], seats[j]) = (seats[j], seats[i]);
                        }
                    }
                }

                if (!better)
                {
                    return;
                }
            }
        }

        /// <summary>
        /// A court's names are near each other's level: their places in the strength order no more than five apart (three
        /// on a court of two). Names as strong as each other may be in any of their places, one each, so the strongest
        /// take the last of theirs and the weakest the first of theirs.
        /// </summary>
        private bool Near(int[] seats, int court)
        {
            var size = CourtSize;
            var (strongest, weakest) = (int.MaxValue, int.MinValue);
            for (var s = court * size; s < (court + 1) * size; s++)
            {
                strongest = Math.Min(strongest, equalFrom[seats[s]]);
                weakest = Math.Max(weakest, equalFrom[seats[s]]);
            }

            if (strongest == weakest)
            {
                return true;
            }

            var (strong, weak, strongLast) = (0, 0, 0);
            for (var s = court * size; s < (court + 1) * size; s++)
            {
                var from = equalFrom[seats[s]];
                if (from == strongest)
                {
                    strong++;
                    strongLast = equalTo[seats[s]];
                }
                else if (from == weakest)
                {
                    weak++;
                }
            }

            return (weakest + weak - 1) - (strongLast - strong + 1) <= size + 1;
        }

        /// <summary>One court's cost: past even, repeats (a partner twice an opponent), then how far apart its sides are.</summary>
        private long Cost(int[] seats, int court)
        {
            int apart;
            int repeats;
            if (CourtSize == 2)
            {
                var (a, b) = (seats[court * 2], seats[(court * 2) + 1]);
                apart = Math.Abs(step[a] - step[b]);
                repeats = opponents[a, b];
            }
            else
            {
                var s = court * 4;
                var (a, b, c, d) = (seats[s], seats[s + 1], seats[s + 2], seats[s + 3]);
                apart = Math.Abs(step[a] + step[b] - step[c] - step[d]);
                repeats = (2 * (partners[a, b] + partners[c, d])) + opponents[a, c] + opponents[a, d] + opponents[b, c] + opponents[b, d];
            }

            return (Math.Max(0, apart - EvenMargin) * PastEven) + (repeats * Repeated) + apart;
        }

        /// <summary>
        /// The two who play singles this round, from those who ticked it: the fewest turns first, then two who haven't
        /// played each other, then the closest in strength, then the strongest.
        /// </summary>
        private int[] SinglesTurn()
        {
            var ticked = order.Where(i => entrants[i].HappyToPlaySingles).ToList();
            if (ticked.Count < 2)
            {
                throw new ArgumentException("A singles court needs two who ticked it.");
            }

            (int A, int B)? best = null;
            (int, int, int, int, int, int) bestKey = default;
            for (var x = 0; x < ticked.Count; x++)
            {
                for (var y = x + 1; y < ticked.Count; y++)
                {
                    var (a, b) = (ticked[x], ticked[y]);
                    var key = (
                        Math.Max(singlesTurns[a], singlesTurns[b]),
                        singlesTurns[a] + singlesTurns[b],
                        opponents[a, b],
                        Math.Abs(step[a] - step[b]),
                        position[a],
                        position[b]);
                    if (best is null || key.CompareTo(bestKey) < 0)
                    {
                        (best, bestKey) = ((a, b), key);
                    }
                }
            }

            var (first, second) = best!.Value;
            singlesTurns[first]++;
            singlesTurns[second]++;
            return [first, second];
        }

        /// <summary>
        /// The round's games from its seats: each side strongest first, the side with the strongest first. By strength,
        /// court 1 has the strongest names, added up.
        /// </summary>
        private List<DrawnGame> Games(int[] seats, bool byStrength)
        {
            var size = CourtSize;
            var courts = seats.Chunk(size)
                .Select(court =>
                {
                    var sides = court.Chunk(size / 2).Select(side => side.OrderBy(i => position[i]).ToArray()).OrderBy(side => position[side[0]]).ToArray();
                    return (Sides: sides, Strength: court.Sum(i => step[i]), Best: court.Min(i => position[i]));
                })
                .ToList();
            if (byStrength)
            {
                courts = [.. courts.OrderBy(c => c.Strength).ThenBy(c => c.Best)];
            }

            return [.. courts.Select((c, n) => new DrawnGame(n + 1, [.. c.Sides[0].Select(Place)], [.. c.Sides[1].Select(Place)]))];
        }

        private void Record(IEnumerable<DrawnGame> games)
        {
            foreach (var game in games)
            {
                var (one, two) = (game.Side1.Select(p => p - 1).ToArray(), game.Side2.Select(p => p - 1).ToArray());
                foreach (var side in new[] { one, two })
                {
                    if (side.Length == 2)
                    {
                        partners[side[0], side[1]]++;
                        partners[side[1], side[0]]++;
                    }
                }

                foreach (var a in one)
                {
                    foreach (var b in two)
                    {
                        opponents[a, b]++;
                        opponents[b, a]++;
                    }
                }
            }
        }

        private static int Place(int index) => index + 1;

        private (int Rating, int Level) Strength(int index) => (entrants[index].Rating, entrants[index].Level ?? 0);

        /// <summary>A Fisher-Yates shuffle from the seed.</summary>
        private static void Shuffle(List<int> names, int seed)
        {
            var random = new SplitMix64((ulong)(uint)seed);
            for (var i = names.Count - 1; i > 0; i--)
            {
                var j = random.Below(i + 1);
                (names[i], names[j]) = (names[j], names[i]);
            }
        }
    }

    /// <summary>
    /// SplitMix64, written out here rather than <see cref="Random"/>, so a seed gives the same numbers on every runtime.
    /// </summary>
    private sealed class SplitMix64(ulong seed)
    {
        private ulong state = seed;

        /// <summary>A number from 0 up to, not including, <paramref name="bound"/>.</summary>
        public int Below(int bound)
        {
            state += 0x9E3779B97F4A7C15;
            var z = state;
            z = (z ^ (z >> 30)) * 0xBF58476D1CE4E5B9;
            z = (z ^ (z >> 27)) * 0x94D049BB133111EB;
            z ^= z >> 31;
            return (int)(z % (ulong)bound);
        }
    }
}
