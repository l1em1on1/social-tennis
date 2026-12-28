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

    [Fact]
    public async Task Club_stats_credit_the_Substitute_and_drop_the_match_from_recent_after_twelve_weeks()
    {
        var game = await SinglesAsync(OneSetOf6);
        await NameInDatabaseAsync(game.LeagueId, game.GameId, game.Una.PlayerId, game.Wes.PlayerId);
        (await SubmitAsync(game.Vic.Client, game.GameId, game.Vic.PlayerId, [Set(2, 6)])).EnsureSuccessStatusCode();

        var path = $"/clubs/{game.ClubId}/stats";
        var email = (await MeAsync(game.Wes.Client)).Email;
        factory.Clock.Now = start.AddDays(83);
        var viewer = await factory.CreateSignedInClientAsync(email);
        var recent = (await viewer.GetFromJsonAsync<GetClubStatsResponse>($"{path}?recent=true"))!;
        var substitute = Assert.Single(recent.Leagues.Players, p => p.Yours);
        Assert.Equal(("Wes", 1, 2, 6), (substitute.Name, substitute.Losses, substitute.GamesFor, substitute.GamesAgainst));
        Assert.DoesNotContain(recent.Leagues.Players, p => p.Name == "Una");

        factory.Clock.Now = start.AddDays(84);
        Assert.Empty((await viewer.GetFromJsonAsync<GetClubStatsResponse>($"{path}?recent=true"))!.Leagues.Players);
        Assert.Equal(1, (await viewer.GetFromJsonAsync<GetClubStatsResponse>(path))!.Leagues.Results);
    }

    [Fact]
    public async Task Club_stats_credit_the_declared_winner_of_a_retirement_even_when_behind_on_games()
    {
        var game = await SinglesAsync(BestOf3MatchTiebreak);
        (await SubmitAsync(game.Una.Client, game.GameId, game.Una.PlayerId, [Set(6, 4), Set(2, 1)], retirementWinner: 2))
            .EnsureSuccessStatusCode();

        var stats = (await game.Vic.Client.GetFromJsonAsync<GetClubStatsResponse>($"/clubs/{game.ClubId}/stats"))!;
        var winner = Assert.Single(stats.Leagues.Players, p => p.Yours);
        Assert.Equal((1, 5, 8), (winner.Wins, winner.GamesFor, winner.GamesAgainst));
        Assert.Equal(1, Assert.Single(stats.Leagues.Players, p => !p.Yours).Losses);
    }
}
