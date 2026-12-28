using System.Net.Http.Json;
using SocialTennis.Api.Features.Clubs.Contracts;

namespace SocialTennis.Api.IntegrationTests;

public partial class ScoreTests
{
    [Fact]
    public async Task Club_stats_count_a_match_once_and_its_deciding_tiebreak_as_one_game()
    {
        var game = await SinglesAsync(BestOf3MatchTiebreak);
        var path = $"/clubs/{game.ClubId}/stats?recent=true";
        Assert.Empty((await game.Wes.Client.GetFromJsonAsync<GetClubStatsResponse>(path))!.Leagues.Players);

        (await SubmitAsync(game.Una.Client, game.GameId, game.Una.PlayerId, [Set(6, 4), Set(5, 6, 4, 7), Set(10, 7)]))
            .EnsureSuccessStatusCode();
        var stats = (await game.Una.Client.GetFromJsonAsync<GetClubStatsResponse>(path))!;
        Assert.Equal((2, 1, 0), (stats.Players, stats.Leagues.Results, stats.Socials.Results));
        Assert.Equal(1, Assert.Single(stats.Leagues.Events).Results);
        var winner = Assert.Single(stats.Leagues.Players, p => p.Yours);
        Assert.Equal((1, 12, 10), (winner.Wins, winner.GamesFor, winner.GamesAgainst));
        Assert.Equal(1, Assert.Single(stats.Leagues.Players, p => !p.Yours).Losses);
    }
}
