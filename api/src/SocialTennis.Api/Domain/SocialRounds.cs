namespace SocialTennis.Api.Domain;

/// <summary>Level is 5 the strongest, or null.</summary>
public sealed record DrawEntrant(int Rating, int? Level, bool HappyToPlaySingles);

/// <summary>
/// RiverStart is ignored for the other formats. SinglesCourts is every court on a week of singles only, else at most
/// one. The same Seed gives the same draw.
/// </summary>
public sealed record DrawShape(SocialFormat Format, RiverStart? RiverStart, int Rounds, int DoublesCourts, int SinglesCourts, int Seed);

/// <summary>Places are numbered from 1 at the top of the list.</summary>
public sealed record DrawnGame(int Court, IReadOnlyList<int> Side1, IReadOnlyList<int> Side2);

public sealed record DrawnRound(int Round, IReadOnlyList<DrawnGame> Games);

/// <summary>
/// Winner is null for a game with no score, or a level one: the singles court outside the river may have either.
/// </summary>
public sealed record PlayedGame(int Court, IReadOnlyList<int> Side1, IReadOnlyList<int> Side2, int? Winner);

/// <summary>
/// The same names in the same order always give the same rounds, and nobody sits out.
/// Strength is Rating, then Level, then the place on the list. Names with the same Rating and Level are on the same
/// step, and the next strength down is one step lower.
/// A game is even when its sides, their steps added up, are no more than two apart. The draw keeps every game even if
/// it can, then repeats partners and opponents as little as it can (a partner counting twice an opponent), then makes
/// the games as even as it can. Round 1 is by level in every format, but a river drawn at random.
/// Neighbouring courts keeps everyone on a court with names no more than five apart in strength order (three on a court
/// of two).
/// A singles court beside doubles goes in turns to everyone who ticked "Happy to play singles": the fewest turns first,
/// then someone new, then the closest in strength.
/// </summary>
public static class SocialRounds
{
    public static IReadOnlyList<DrawnRound> Draw(IReadOnlyList<DrawEntrant> entrants, DrawShape shape) => new Drawing(entrants, shape).Rounds();

    /// <summary>
    /// Played has a winner on every court of the river in its last round. Winners go up a court and losers go down,
    /// staying at the ends, so each court has two pairs. Each new side is one from each, the way that repeats the
    /// fewest partners, then by the draw's rule. The singles court beside doubles is outside the river: those coming
    /// off it take the river places of those going on, the stronger the higher court. An empty place is the weakest,
    /// and didn't tick.
    /// </summary>
    public static IReadOnlyList<DrawnGame> RiverNext(IReadOnlyList<DrawEntrant> entrants, DrawShape shape, IReadOnlyList<IReadOnlyList<PlayedGame>> played) =>
        new Drawing(entrants, shape).RiverNext(played);

    private sealed class Drawing
    {
        private readonly IReadOnlyList<DrawEntrant> entrants;
        private readonly DrawShape shape;
        private readonly DrawStrength strength;
        private readonly DrawMeetings meetings;
        private readonly RoundSettling settling;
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
            strength = new DrawStrength(entrants);
            meetings = new DrawMeetings(entrants.Count);
            settling = new RoundSettling(strength, meetings, CourtSize, shape.Format == SocialFormat.NeighbouringCourts);
            singlesTurns = new int[entrants.Count];
        }

        private bool AllSingles => shape.DoublesCourts == 0;

        private bool SinglesBesideDoubles => !AllSingles && shape.SinglesCourts == 1;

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
                var singles = SinglesBesideDoubles ? SinglesTurn() : [];
                var seats = ByLevel([.. strength.StrongestFirst.Where(i => !singles.Contains(i))]);
                // Round 1 is by level, and always even: four in a row are at most a step apart each.
                var games = WithSingles(GamesByStrength(round == 1 ? seats : settling.Settled(seats, round)), singles);
                Record(games);
                rounds.Add(new DrawnRound(round, games));
            }

            return rounds;
        }

        /// <summary>
        /// A singles court beside doubles goes to two who ticked it, as a first turn does in the other formats: they
        /// play outside the river.
        /// </summary>
        private List<DrawnGame> River()
        {
            var aside = SinglesBesideDoubles ? SinglesTurn() : [];
            if (shape.RiverStart != RiverStart.AtRandom)
            {
                return WithSingles(GamesByStrength(ByLevel([.. strength.StrongestFirst.Where(i => !aside.Contains(i))])), aside);
            }

            var river = Enumerable.Range(0, entrants.Count).Where(i => !aside.Contains(i)).ToList();
            Shuffle(river, shape.Seed);
            return WithSingles(Games(river.Chunk(CourtSize).Select(court => EvenSides([.. court.OrderBy(strength.Position)]))), aside);
        }

        public List<DrawnGame> RiverNext(IReadOnlyList<IReadOnlyList<PlayedGame>> played)
        {
            var last = played.Count > 0 ? played[^1] : throw new ArgumentException("No round has been played.", nameof(played));
            foreach (var round in played)
            {
                RecordPlayed(round);
            }

            var arrivals = Arrivals(last);
            var singles = SinglesBesideDoubles ? NextSingles(last, arrivals) : [];
            return WithSingles(Games(arrivals.Select(court => AllSingles ? [court.Upper[0], court.Lower[0]] : PairsSplit(court.Upper, court.Lower))), singles);
        }

        private void RecordPlayed(IReadOnlyList<PlayedGame> round)
        {
            Record(round.Select(g => new DrawnGame(g.Court, g.Side1, g.Side2)));
            if (SinglesBesideDoubles)
            {
                foreach (var name in OnSingles(round))
                {
                    singlesTurns[name]++;
                }
            }
        }

        private static int[] OnSingles(IReadOnlyList<PlayedGame> round) =>
            [.. round.Where(g => g.Side1.Count == 1).SelectMany(g => g.Side1.Concat(g.Side2)).Select(Index)];

        /// <summary>
        /// Who comes to each court of the river: the side from above, or court 1's winners, and the side from below, or
        /// the bottom court's losers.
        /// </summary>
        private List<(int[] Upper, int[] Lower)> Arrivals(IReadOnlyList<PlayedGame> last)
        {
            var river = last.Where(g => AllSingles || g.Side1.Count == 2).OrderBy(g => g.Court).ToList();
            var courts = AllSingles ? shape.SinglesCourts : shape.DoublesCourts;
            if (river.Count != courts || river.Any(g => g.Winner is not (1 or 2)))
            {
                throw new ArgumentException("Every court of the river needs a winner.", nameof(last));
            }

            static int[] Side(PlayedGame game, bool won) => [.. ((game.Winner == 1) == won ? game.Side1 : game.Side2).Select(Index)];
            var winners = river.Select(g => Side(g, won: true)).ToList();
            var losers = river.Select(g => Side(g, won: false)).ToList();
            return [.. Enumerable.Range(0, courts).Select(court => (
                court == 0 ? winners[0] : losers[court - 1],
                court == courts - 1 ? losers[court] : winners[court + 1]))];
        }

        /// <summary>Those coming off it take the river places of those going on, the stronger the higher court.</summary>
        private int[] NextSingles(IReadOnlyList<PlayedGame> last, List<(int[] Upper, int[] Lower)> arrivals)
        {
            var on = OnSingles(last);
            if (on.Length != 2)
            {
                throw new ArgumentException("The singles court beside the river needs its two.", nameof(last));
            }

            var singles = entrants.Count(e => e.HappyToPlaySingles) >= 2 ? SinglesTurn() : on;
            var coming = new Queue<int>(on.Where(i => !singles.Contains(i)).OrderBy(strength.Position));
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

            return singles;
        }

        /// <summary>
        /// Each side one from each pair, the way that repeats the fewest partners, then by the draw's own rule, then the
        /// first way.
        /// </summary>
        private int[] PairsSplit(int[] upper, int[] lower)
        {
            int[] one = [upper[0], lower[0], upper[1], lower[1]];
            int[] other = [upper[0], lower[1], upper[1], lower[0]];
            (int, long) Key(int[] seats) =>
                (meetings.Partnered(seats[0], seats[1]) + meetings.Partnered(seats[2], seats[3]), settling.Cost(seats, 0));
            return Key(other).CompareTo(Key(one)) < 0 ? other : one;
        }

        /// <summary>A court's first two seats are a side, its last two the other.</summary>
        private int[] ByLevel(int[] strongestFirst) => [.. strongestFirst.Chunk(CourtSize).SelectMany(EvenSides)];

        /// <summary>The best and the weakest against the two in the middle.</summary>
        private static int[] EvenSides(int[] court) => court.Length == 4 ? [court[0], court[3], court[1], court[2]] : court;

        /// <summary>
        /// The fewest turns first, then two who haven't played each other, then the closest in strength, then the
        /// strongest.
        /// </summary>
        private int[] SinglesTurn()
        {
            var ticked = strength.StrongestFirst.Where(i => entrants[i].HappyToPlaySingles).ToList();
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
                        meetings.Opposed(a, b),
                        Math.Abs(strength.Step(a) - strength.Step(b)),
                        strength.Position(a),
                        strength.Position(b));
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

        /// <summary>Court 1 has the strongest names, added up.</summary>
        private List<DrawnGame> GamesByStrength(int[] seats) =>
            Games(seats.Chunk(CourtSize).OrderBy(court => court.Sum(strength.Step)).ThenBy(court => court.Min(strength.Position)));

        private List<DrawnGame> Games(IEnumerable<int[]> courts) => [.. courts.Select((seats, index) => Game(index + 1, seats))];

        /// <summary>The singles court comes after the others. Nobody, where there isn't one.</summary>
        private List<DrawnGame> WithSingles(List<DrawnGame> games, int[] singles) =>
            singles.Length == 0 ? games : [.. games, Game(games.Count + 1, singles)];

        /// <summary>Each side strongest first, the side with the strongest first.</summary>
        private DrawnGame Game(int court, int[] seats)
        {
            var sides = seats.Chunk(seats.Length / 2)
                .Select(side => side.OrderBy(strength.Position).ToArray())
                .OrderBy(side => strength.Position(side[0]))
                .ToArray();
            return new DrawnGame(court, [.. sides[0].Select(Place)], [.. sides[1].Select(Place)]);
        }

        private void Record(IEnumerable<DrawnGame> games)
        {
            foreach (var game in games)
            {
                meetings.Record([.. game.Side1.Select(Index)], [.. game.Side2.Select(Index)]);
            }
        }

        private static int Place(int index) => index + 1;

        private static int Index(int place) => place - 1;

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
}
