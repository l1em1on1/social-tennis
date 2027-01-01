namespace SocialTennis.Api.Domain;

/// <summary>
/// Makes a round's games as good as it can, by swapping names between seats. A round is its courts' seats in a row, a
/// court's first half a side and its last half the other. Neighbouring keeps everyone near their strength.
/// </summary>
internal sealed class RoundSettling(DrawStrength strength, DrawMeetings meetings, int courtSize, bool neighbouring)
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

    /// <summary>
    /// Settles the round, then, so as not to stop at the first arrangement no single swap improves, shakes it up with
    /// three swaps drawn from a fixed seed, settles it again, and returns the best it has seen.
    /// </summary>
    public int[] Settled(int[] round, int number)
    {
        var (current, currentCost) = Settle(round);
        if (round.Length <= 2)
        {
            return current;
        }

        var (best, bestCost) = (current, currentCost);
        var random = new SplitMix64(ShakeSeed + (ulong)number);
        var shakes = Math.Clamp(ShakeWork / (round.Length * round.Length * round.Length), MinShakes, MaxShakes);
        for (var shake = 0; shake < shakes; shake++)
        {
            var (trial, cost) = Settle(Shaken(current, random));
            if (cost <= currentCost)
            {
                (current, currentCost) = (trial, cost);
            }

            if (cost < bestCost)
            {
                (best, bestCost) = (trial, cost);
            }
        }

        return best;
    }

    private int[] Shaken(int[] round, SplitMix64 random)
    {
        var seats = (int[])round.Clone();
        for (var moved = 0; moved < 3;)
        {
            var (i, j) = (random.Below(seats.Length), random.Below(seats.Length));
            if (SameSide(i, j))
            {
                continue;
            }

            TrySwap(seats, i, j);
            moved++;
        }

        return seats;
    }

    /// <summary>Swaps names two at a time, any two seats, keeping each swap that lowers the cost, until none does.</summary>
    private (int[] Seats, long Cost) Settle(int[] round)
    {
        var seats = (int[])round.Clone();
        long[] costs = [.. Enumerable.Range(0, seats.Length / courtSize).Select(court => Cost(seats, court))];
        for (var pass = 0; pass < MaxPasses; pass++)
        {
            var better = false;
            for (var i = 0; i < seats.Length; i++)
            {
                for (var j = i + 1; j < seats.Length; j++)
                {
                    better |= !SameSide(i, j) && SwapIfCheaper(seats, costs, i, j);
                }
            }

            if (!better)
            {
                break;
            }
        }

        return (seats, costs.Sum());
    }

    private bool SwapIfCheaper(int[] seats, long[] costs, int i, int j)
    {
        if (!TrySwap(seats, i, j))
        {
            return false;
        }

        var (courtI, courtJ) = (i / courtSize, j / courtSize);
        var oneCourt = courtI == courtJ;
        var before = costs[courtI] + (oneCourt ? 0 : costs[courtJ]);
        var (afterI, afterJ) = (Cost(seats, courtI), oneCourt ? 0 : Cost(seats, courtJ));
        if (afterI + afterJ >= before)
        {
            Swap(seats, i, j);
            return false;
        }

        costs[courtI] = afterI;
        if (!oneCourt)
        {
            costs[courtJ] = afterJ;
        }

        return true;
    }

    /// <summary>A swap of these changes nothing: they're partners, or the two on a court of two.</summary>
    private bool SameSide(int i, int j) =>
        i / courtSize == j / courtSize && (courtSize == 2 || (i % courtSize) / 2 == (j % courtSize) / 2);

    /// <summary>False, with nothing changed, where it would put names too far apart for neighbouring courts.</summary>
    private bool TrySwap(int[] seats, int i, int j)
    {
        Swap(seats, i, j);
        if (!neighbouring || (Near(seats, i / courtSize) && Near(seats, j / courtSize)))
        {
            return true;
        }

        Swap(seats, i, j);
        return false;
    }

    private static void Swap(int[] seats, int i, int j) => (seats[i], seats[j]) = (seats[j], seats[i]);

    /// <summary>
    /// Their places in the strength order no more than five apart (three on a court of two). Names as strong as
    /// each other may be in any of their places, one each, so the strongest take the last of theirs and the weakest
    /// the first.
    /// </summary>
    private bool Near(int[] seats, int court)
    {
        var (strongest, weakest) = (int.MaxValue, int.MinValue);
        for (var s = court * courtSize; s < (court + 1) * courtSize; s++)
        {
            strongest = Math.Min(strongest, strength.EqualRange(seats[s]).From);
            weakest = Math.Max(weakest, strength.EqualRange(seats[s]).From);
        }

        if (strongest == weakest)
        {
            return true;
        }

        var (strong, weak, strongLast) = (0, 0, 0);
        for (var s = court * courtSize; s < (court + 1) * courtSize; s++)
        {
            var (from, to) = strength.EqualRange(seats[s]);
            if (from == strongest)
            {
                strong++;
                strongLast = to;
            }
            else if (from == weakest)
            {
                weak++;
            }
        }

        return (weakest + weak - 1) - (strongLast - strong + 1) <= courtSize + 1;
    }

    /// <summary>
    /// Past even, then repeats (a partner twice an opponent), then how far apart its sides are.
    /// </summary>
    public long Cost(int[] seats, int court)
    {
        int apart;
        int repeats;
        if (courtSize == 2)
        {
            var (a, b) = (seats[court * 2], seats[(court * 2) + 1]);
            apart = Math.Abs(strength.Step(a) - strength.Step(b));
            repeats = meetings.Opposed(a, b);
        }
        else
        {
            var s = court * 4;
            var (a, b, c, d) = (seats[s], seats[s + 1], seats[s + 2], seats[s + 3]);
            apart = Math.Abs(strength.Step(a) + strength.Step(b) - strength.Step(c) - strength.Step(d));
            repeats = (2 * (meetings.Partnered(a, b) + meetings.Partnered(c, d)))
                + meetings.Opposed(a, c) + meetings.Opposed(a, d) + meetings.Opposed(b, c) + meetings.Opposed(b, d);
        }

        return (Math.Max(0, apart - EvenMargin) * PastEven) + (repeats * Repeated) + apart;
    }
}
