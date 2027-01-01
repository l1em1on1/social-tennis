using SocialTennis.Api.Domain;

namespace SocialTennis.Api.UnitTests;

public class LeagueFormatTests
{
    [Theory]
    [InlineData(LeagueType.SinglesMen, GameKind.Singles)]
    [InlineData(LeagueType.SinglesWomen, GameKind.Singles)]
    [InlineData(LeagueType.SinglesMixed, GameKind.Singles)]
    [InlineData(LeagueType.DoublesMen, GameKind.Doubles)]
    [InlineData(LeagueType.DoublesWomen, GameKind.Doubles)]
    [InlineData(LeagueType.DoublesMix, GameKind.Doubles)]
    [InlineData(LeagueType.Foursomes, GameKind.Doubles)]
    public void A_league_goes_by_the_ratings_of_the_games_it_plays(LeagueType type, GameKind kind) =>
        Assert.Equal(kind, LeagueFormat.Of(type).Kind);
}
