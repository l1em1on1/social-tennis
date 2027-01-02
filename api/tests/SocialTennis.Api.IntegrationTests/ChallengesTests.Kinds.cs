using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Challenges.Contracts;
using SocialTennis.Api.Features.Clubs.Contracts;
using SocialTennis.Api.Jobs;

namespace SocialTennis.Api.IntegrationTests;

public sealed partial class ChallengesTests
{
    private static Task<HttpResponseMessage> SwitchAsync(HttpClient client, Guid clubId, bool? letsChallengesCount) =>
        client.PutAsJsonAsync($"/clubs/{clubId}/challenge-switch", new { letsChallengesCount });

    private static async Task<IReadOnlyList<ClubChallengeResult>> ClubListAsync(HttpClient client, Guid clubId, string query = "") =>
        (await client.GetFromJsonAsync<GetClubChallengeResultsResponse>($"/clubs/{clubId}/challenge-results{query}"))!.Results;

    private static async Task<StatsResponse> StatsAsync(Person person, Guid clubId) =>
        (await person.Client.GetFromJsonAsync<StatsResponse>($"/clubs/{clubId}/stats"))!;

    private async Task<(int Singles, int Doubles)> RatedGamesAsync(Person person)
    {
        Assert.Equal(JobRunner.Succeeded, await JobRunner.RunAsync(factory.Services, "work-out-ratings", CancellationToken.None));
        await using var scope = factory.Services.CreateAsyncScope();
        var member = await scope.ServiceProvider.GetRequiredService<TennisDbContext>().ClubMemberships.SingleAsync(m => m.PlayerId == person.PlayerId);
        return (member.SinglesResults ?? 0, member.DoublesResults ?? 0);
    }

    private static async Task<Guid> SettledAsync(Person by, Guid clubId, Person opponent, string kind, int first, int second, object? scoreFormat = null)
    {
        var id = await MadeAsync(by, clubId, Singles(opponent, kind: kind, scoreFormat: scoreFormat));
        await DoneAsync(opponent, id, "accepted");
        Assert.Equal(HttpStatusCode.NoContent, (await ConfirmAsync(opponent, id, (await ScoredAsync(by, id, Games(first, second))).Version)).StatusCode);
        return id;
    }

    [Theory]
    [InlineData("Counts", true, 1)]
    [InlineData("Friendly", true, 0)]
    [InlineData("Private", false, 0)]
    public async Task Its_kind_says_whether_the_club_sees_it_and_whether_it_counts_towards_ratings(string kind, bool seen, int rated)
    {
        var (clubId, manager, ann, bob) = await PairAsync();
        (await SwitchAsync(manager, clubId, true)).EnsureSuccessStatusCode();

        await SettledAsync(ann, clubId, bob, kind, 10, 8);

        var stats = await StatsAsync(bob, clubId);
        Assert.Equal(seen ? (1, 18) : (0, 0), (stats.Results, stats.Games));
        var list = (await manager.GetFromJsonAsync<GetClubChallengeResultsResponse>($"/clubs/{clubId}/challenge-results"))!;
        Assert.Equal((seen ? 1 : 0, seen ? 1 : 0), (list.Results.Count, list.Page.Total));
        Assert.Equal((rated, 0), await RatedGamesAsync(ann));
    }

    [Fact]
    public async Task A_score_waiting_or_queried_reaches_neither_the_club_nor_ratings()
    {
        var (clubId, manager, ann, bob) = await PairAsync();
        (await SwitchAsync(manager, clubId, true)).EnsureSuccessStatusCode();
        var id = await MadeAsync(ann, clubId, Singles(bob, kind: "Counts"));
        await DoneAsync(bob, id, "accepted");
        async Task NothingAsync()
        {
            Assert.Equal(0, (await StatsAsync(ann, clubId)).Results);
            Assert.Empty(await ClubListAsync(manager, clubId));
            Assert.Equal((0, 0), await RatedGamesAsync(ann));
        }

        var anns = await ScoredAsync(ann, id, Games(10, 8));
        await NothingAsync();
        var bobs = await ScoredAsync(bob, id, Games(8, 8), anns.Version);
        await NothingAsync();

        await ConfirmAsync(ann, id, bobs.Version);
        var drawn = Assert.Single((await StatsAsync(ann, clubId)).Players, p => p.Yours);
        Assert.Equal((0, 1, 0, 8, 8), (drawn.Wins, drawn.Draws, drawn.Losses, drawn.GamesFor, drawn.GamesAgainst));
        Assert.Equal((1, 0), await RatedGamesAsync(ann));
    }

    [Fact]
    public async Task The_clubs_switch_is_for_new_ones_and_its_managers()
    {
        var (clubId, manager, ann, bob) = await PairAsync();
        var (_, elsewhere) = await ClubAsync();
        var admin = await Host.AdminClientAsync();
        async Task<bool> CanCountAsync() => (await ann.Client.GetFromJsonAsync<GetChallengeCandidatesResponse>(
            $"/clubs/{clubId}/players/{ann.PlayerId}/challenge-candidates"))!.CanCount;

        Assert.False(await CanCountAsync());
        Assert.Equal("challenges-dont-count", await ConflictTypeAsync(await MakeAsync(ann, clubId, Singles(bob, kind: "Counts"))));
        foreach (var (other, answer) in new[] { (ann.Client, HttpStatusCode.Forbidden), (elsewhere, HttpStatusCode.NotFound) })
        {
            Assert.Equal(answer, (await SwitchAsync(other, clubId, true)).StatusCode);
            Assert.Equal(answer, await StatusAsync(other, $"/clubs/{clubId}/challenge-results"));
        }

        Assert.Equal(HttpStatusCode.BadRequest, (await SwitchAsync(manager, clubId, null)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await SwitchAsync(admin, clubId, true)).StatusCode);
        Assert.True(await CanCountAsync());
        Assert.True((await manager.GetFromJsonAsync<GetClubResponse>($"/clubs/{clubId}"))!.LetsChallengesCount);
        await SettledAsync(ann, clubId, bob, "Counts", 10, 8);

        Assert.Equal(HttpStatusCode.NoContent, (await SwitchAsync(manager, clubId, false)).StatusCode);
        Assert.Equal("challenges-dont-count", await ConflictTypeAsync(await MakeAsync(ann, clubId, Singles(bob, kind: "Counts"))));
        Assert.Equal((1, 0), await RatedGamesAsync(ann));
    }

    [Fact]
    public async Task The_managers_list_has_who_played_and_the_score_a_page_at_a_time()
    {
        var (clubId, manager, ann, bob) = await PairAsync();
        var sets = await SettledAsync(ann, clubId, bob, "Friendly", 6, 4, OneSet);
        var games = await SettledAsync(bob, clubId, ann, "Friendly", 7, 9);

        var all = await ClubListAsync(manager, clubId);
        Assert.Equal(new[] { sets, games }.Order(), all.Select(r => r.Id).Order());
        var scored = Assert.Single(all, r => r.Id == sets);
        Assert.Equal(["Ann"], scored.Side1);
        Assert.Equal(["Bob"], scored.Side2);
        Assert.Equal((new ScoreFormat(6, 1, false), new ScoreSet(6, 4, null, null), 1, Today), (scored.ScoreFormat, Assert.Single(scored.Sets), scored.Winner!.Value, scored.Date));
        Assert.Null(Assert.Single(all, r => r.Id == games).ScoreFormat);
        Assert.Equal(all[1].Id, Assert.Single(await ClubListAsync(manager, clubId, "?offset=1&limit=1")).Id);
        Assert.Equal(HttpStatusCode.BadRequest, await StatusAsync(manager, $"/clubs/{clubId}/challenge-results?limit=51"));
    }
}
