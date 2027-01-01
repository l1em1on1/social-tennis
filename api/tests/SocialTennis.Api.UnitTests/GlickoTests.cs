using SocialTennis.Api.Domain;

namespace SocialTennis.Api.UnitTests;

public class GlickoTests
{
    /// <summary>The worked example in Glickman's "Example of the Glicko-2 system": one win, then two defeats.</summary>
    [Fact]
    public void The_papers_example_comes_out_as_it_does_there()
    {
        var player = new Glicko(1_500, 200, 0.06);
        var own = GlickoSide.Of([player]);
        GlickoResult Against(double rating, double deviation, double score) => new(own, new(rating, deviation), Share: 1, score, Weight: 1);

        var after = GlickoPeriod.Played(player, [Against(1_400, 30, 1), Against(1_550, 100, 0), Against(1_700, 300, 0)]);

        Assert.Equal(1_464.06, after.Rating, 0.02);
        Assert.Equal(151.52, after.Deviation, 0.01);
        Assert.Equal(0.05999, after.Volatility, 0.00001);
    }

    [Fact]
    public void A_date_away_leaves_the_Rating_and_makes_it_less_sure_up_to_a_new_Players()
    {
        var away = GlickoPeriod.Away(new(1_600, 100, 0.06));

        Assert.Equal(1_600, away.Rating);
        Assert.InRange(away.Deviation, 100.01, 101);
        Assert.Equal(Glicko.MaxDeviation, GlickoPeriod.Away(Glicko.StartingAt(1_500)).Deviation);
    }

    [Fact]
    public void A_big_surprise_raises_the_volatility()
    {
        var settled = new Glicko(1_500, 50, 0.06);
        var upsets = Enumerable.Repeat(new GlickoResult(GlickoSide.Of([settled]), new(2_100, 50), Share: 1, Score: 1, Weight: 1), 8).ToList();

        Assert.True(GlickoPeriod.Played(settled, upsets).Volatility > 0.06);
    }
}
