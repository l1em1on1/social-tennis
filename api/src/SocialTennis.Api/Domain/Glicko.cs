namespace SocialTennis.Api.Domain;

/// <summary>
/// A Rating with how unsure it is: about 95% likely to be within two Deviations. Volatility is how far results swing
/// from what's expected.
/// </summary>
public readonly record struct Glicko(double Rating, double Deviation, double Volatility)
{
    /// <summary>For one with no results yet, and the least sure a Rating can be.</summary>
    public const double MaxDeviation = 350;

    private const double StartVolatility = 0.06;

    public static Glicko StartingAt(double rating) => new(rating, MaxDeviation, StartVolatility);
}

/// <summary>
/// One Side's result as one of its Players meets it: Own is their Side, Share how much of it they are (a half in
/// doubles) and Score 1, ½ or 0. Weight counts the game as that much of one.
/// </summary>
public readonly record struct GlickoResult(GlickoSide Own, GlickoSide Other, double Share, double Score, double Weight);

/// <summary>A Side's Rating is its Players' average, and so is how unsure it is, theirs being independent.</summary>
public readonly record struct GlickoSide(double Rating, double Deviation)
{
    public static GlickoSide Of(IReadOnlyCollection<Glicko> players) =>
        new(players.Average(p => p.Rating), Math.Sqrt(players.Sum(p => p.Deviation * p.Deviation)) / players.Count);
}

/// <summary>
/// Glicko-2, one date's games at a time (glicko.net/glicko/glicko2.pdf). The paper is for one against one: a Side is
/// rated as one player here, and moves each of its Players by their Share.
/// </summary>
public static class GlickoPeriod
{
    /// <summary>Between the paper's scale and the one Ratings are shown on.</summary>
    private const double Units = 173.7178;

    /// <summary>The paper's τ: how fast Volatility may change.</summary>
    private const double Restraint = 0.5;

    private const double Tolerance = 1e-6;

    /// <summary>A date others played on: the Rating stays and grows less sure.</summary>
    public static Glicko Away(Glicko player) =>
        player with { Deviation = Math.Min(Glicko.MaxDeviation, Units * Hypotenuse(player.Deviation / Units, player.Volatility)) };

    public static Glicko Played(Glicko player, IReadOnlyCollection<GlickoResult> results)
    {
        var information = 0.0;
        var surprise = 0.0;
        foreach (var result in results)
        {
            var impact = ImpactOf(result.Other.Deviation / Units);
            var expected = 1 / (1 + Math.Exp(-impact * (result.Own.Rating - result.Other.Rating) / Units));
            information += result.Weight * Math.Pow(result.Share * impact, 2) * expected * (1 - expected);
            surprise += result.Weight * result.Share * impact * (result.Score - expected);
        }

        var variance = 1 / information;
        var deviation = player.Deviation / Units;
        var volatility = VolatilityOf(player.Volatility, deviation, variance, variance * surprise);
        var before = Hypotenuse(deviation, volatility);
        var after = 1 / Math.Sqrt((1 / (before * before)) + information);
        return new(player.Rating + (Units * after * after * surprise), Units * after, volatility);
    }

    /// <summary>The paper's g: a result against someone less sure says less.</summary>
    private static double ImpactOf(double deviation) => 1 / Math.Sqrt(1 + (3 * deviation * deviation / (Math.PI * Math.PI)));

    /// <summary>The paper's step 5, by its names: the Illinois method on f.</summary>
    private static double VolatilityOf(double volatility, double deviation, double variance, double delta)
    {
        var a = Math.Log(volatility * volatility);
        var spread = (deviation * deviation) + variance;
        double F(double x)
        {
            var e = Math.Exp(x);
            return (e * ((delta * delta) - spread - e) / (2 * Math.Pow(spread + e, 2))) - ((x - a) / (Restraint * Restraint));
        }

        var low = a;
        double high;
        if (delta * delta > spread)
        {
            high = Math.Log((delta * delta) - spread);
        }
        else
        {
            var steps = 1;
            while (F(a - (steps * Restraint)) < 0)
            {
                steps++;
            }

            high = a - (steps * Restraint);
        }

        var (atLow, atHigh) = (F(low), F(high));
        while (Math.Abs(high - low) > Tolerance)
        {
            var next = low + ((low - high) * atLow / (atHigh - atLow));
            var atNext = F(next);
            if (atNext * atHigh <= 0)
            {
                (low, atLow) = (high, atHigh);
            }
            else
            {
                atLow /= 2;
            }

            (high, atHigh) = (next, atNext);
        }

        return Math.Exp(low / 2);
    }

    private static double Hypotenuse(double a, double b) => Math.Sqrt((a * a) + (b * b));
}
