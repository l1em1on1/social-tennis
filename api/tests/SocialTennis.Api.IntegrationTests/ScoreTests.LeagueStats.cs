using System.Net;
using System.Net.Http.Json;
using SocialTennis.Api.Features.Clubs.Contracts;

namespace SocialTennis.Api.IntegrationTests;

public partial class ScoreTests
{
    private static async Task<GetClubStatsResponse> LeagueStatsAsync(HttpClient viewer, Guid leagueId) =>
        (await viewer.GetFromJsonAsync<GetClubStatsResponse>($"/leagues/{leagueId}/stats"))!;

    [Fact]
    public async Task League_stats_credit_a_doubles_substitute_without_granting_ladder_access()
    {
        var (manager, clubId, leagueId, gameId, players) = await DoublesAsync();
        var sam = await MemberAsync(manager, clubId, "Sam");
        var ann = players[0];
        (await NameAsync(ann.Client, gameId, players[1].PlayerId, ann.PlayerId, sam.PlayerId)).EnsureSuccessStatusCode();
        (await SubmitAsync(ann.Client, gameId, ann.PlayerId, [Set(6, 2)])).EnsureSuccessStatusCode();

        var stats = await LeagueStatsAsync(manager, leagueId);
        Assert.Equal((4, 1, 8), (stats.Players.Count, stats.Results, stats.Games));
        Assert.Equal(1, Assert.Single(stats.Players, p => p.Name == "Sam").Wins);
        Assert.DoesNotContain(stats.Players, p => p.Name == "Bob");
        Assert.Equal(HttpStatusCode.NotFound, (await sam.Client.GetAsync($"/leagues/{leagueId}/stats")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await manager.GetAsync($"/leagues/{Guid.NewGuid()}/stats")).StatusCode);
    }

    [Fact]
    public async Task League_stats_skip_unplayed_matches_and_replace_a_tiebreak_with_the_corrected_retirement()
    {
        var game = await SinglesAsync(BestOf3MatchTiebreak);
        var viewer = game.Vic.Client;
        Assert.Empty((await LeagueStatsAsync(viewer, game.LeagueId)).Players);
        (await VoidAsync(game.Manager, game.GameId)).EnsureSuccessStatusCode();
        Assert.Empty((await LeagueStatsAsync(viewer, game.LeagueId)).Players);
        (await UnvoidAsync(game.Manager, game.GameId)).EnsureSuccessStatusCode();

        (await SubmitAsync(game.Una.Client, game.GameId, game.Una.PlayerId, [Set(6, 4), Set(5, 6, 4, 7), Set(10, 7)]))
            .EnsureSuccessStatusCode();
        var before = await LeagueStatsAsync(viewer, game.LeagueId);
        Assert.Equal((1, 22), (before.Results, before.Games));
        Assert.Equal(1, Assert.Single(before.Players, p => p.Yours).Losses);

        var version = (await GameAsync(viewer, game.GameId)).Score!.Version;
        (await CorrectAsync(viewer, game.GameId, game.Vic.PlayerId, version, [Set(6, 4), Set(2, 1)], retirementWinner: 2))
            .EnsureSuccessStatusCode();
        var after = await LeagueStatsAsync(viewer, game.LeagueId);
        Assert.Equal((1, 13), (after.Results, after.Games));
        var vic = Assert.Single(after.Players, p => p.Yours);
        Assert.Equal((1, 0, 5, 8), (vic.Wins, vic.Losses, vic.GamesFor, vic.GamesAgainst));
    }

    [Fact]
    public async Task League_stats_keep_closed_stages_when_the_next_one_starts()
    {
        var (manager, leagueId, players, teams) = await TwoDivisionsAsync();
        var ladder = await LadderOfAsync(manager, leagueId);
        for (var i = 0; i < 2; i++)
        {
            var player = players[i * 2];
            var gameId = ladder.Divisions[i].Games.Single().Id;
            (await SubmitAsync(player.Client, gameId, player.PlayerId, [Set(6, 4), Set(6, 4)])).EnsureSuccessStatusCode();
        }
        (await CloseAsync(manager, leagueId, Order([teams[0], teams[1]], [teams[2], teams[3]]), start: Day(8, 1), end: Day(8, 31)))
            .EnsureSuccessStatusCode();

        var stats = await LeagueStatsAsync(manager, leagueId);
        Assert.Equal((4, 2, 40), (stats.Players.Count, stats.Results, stats.Games));
    }

    [Fact]
    public async Task League_stats_follow_each_Foursomes_player_across_partner_changes()
    {
        var (manager, leagueId, players, teams) = await FoursomesAsync(Eight[..4]);
        await StartAsync(manager, leagueId, teams, divisions: [4]);
        var division = (await LadderOfAsync(manager, leagueId)).Divisions.Single();
        var ann = players[0];
        (await SubmitAsync(ann.Client, PairedGame(division, teams, 0, 1).Id, ann.PlayerId, [Set(6, 2)])).EnsureSuccessStatusCode();
        (await SubmitAsync(ann.Client, PairedGame(division, teams, 0, 2).Id, ann.PlayerId, [Set(3, 6)])).EnsureSuccessStatusCode();

        var stats = await LeagueStatsAsync(ann.Client, leagueId);
        Assert.Equal((4, 2, 17), (stats.Players.Count, stats.Results, stats.Games));
        var own = Assert.Single(stats.Players, p => p.Yours);
        Assert.Equal((1, 1, 9, 8), (own.Wins, own.Losses, own.GamesFor, own.GamesAgainst));
    }
}
