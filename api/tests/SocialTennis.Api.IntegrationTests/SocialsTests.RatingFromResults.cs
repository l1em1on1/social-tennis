using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Clubs.Contracts;
using SocialTennis.Api.Features.Games.Contracts;
using SocialTennis.Api.Features.Leagues.Contracts;
using SocialTennis.Api.Jobs;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// Here, since the job works on every row there is, and these tests have a database of their own. The arithmetic is
/// RatingReplayTests'.
/// </summary>
public partial class SocialsTests
{
    private Task<int> WorkOutRatingsAsync() => JobRunner.RunAsync(factory.Services, "work-out-ratings", CancellationToken.None);

    private static async Task<Dictionary<Guid, int?>> WorkedOutAsync(HttpClient manager, Guid clubId, GameKind kind = GameKind.Doubles) =>
        (await manager.GetFromJsonAsync<GetClubMembersResponse>($"/clubs/{clubId}/members"))!.Members
            .ToDictionary(m => m.PlayerId, m => kind == GameKind.Singles ? m.SinglesRating : m.DoublesRating);

    private static async Task<Guid> LeagueGameAsync(HttpClient manager, Guid clubId, Person first, Person second)
    {
        var leagueId = await CreateLeagueAsync(manager, clubId, ALeague(
            name: "Summer Singles",
            startDate: Iso(Today.AddDays(-10)),
            endDate: Iso(Today.AddDays(80)),
            scoreFormat: new { gamesPerSet = 6, setsPerGame = 3, matchTiebreakDecider = false }));
        foreach (var person in new[] { first, second })
        {
            (await manager.PutAsync($"/leagues/{leagueId}/participants/{person.PlayerId}", null)).EnsureSuccessStatusCode();
        }

        var league = await LeagueAsync(manager, leagueId);
        (await manager.PostAsJsonAsync(
            $"/leagues/{leagueId}/start",
            new { ladder = new[] { TeamOf(league, first.PlayerId), TeamOf(league, second.PlayerId) }, divisions = new[] { league.Teams.Count }, leftOut = Array.Empty<Guid>(), removed = Array.Empty<Guid>() }))
            .EnsureSuccessStatusCode();
        return (await first.Client.GetFromJsonAsync<GetLeagueLadderResponse>($"/leagues/{leagueId}/ladder"))!.Divisions.Single().Games.Single().Id;
    }

    private static object[] Sets(params (int First, int Second)[] sets) =>
        [.. sets.Select(set => new { first = set.First, second = set.Second, firstTiebreak = (int?)null, secondTiebreak = (int?)null })];

    [Fact]
    public async Task An_Admins_run_waits_for_the_Clubs_replay_before_reading_scores()
    {
        var admin = await factory.AdminClientAsync();
        var (clubId, manager, socialId, _) = await DrawingAsync("ABC", "", ("keepScores", true));
        var gameId = await DrawnWithLouAsync(manager, socialId);
        factory.Clock.Now = London(Today, 19, 15);

        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<TennisDbContext>();
        await using var replay = await ClubRatingsLock.BeginAsync(db, clubId, CancellationToken.None);
        var holder = await db.Database.SqlQuery<int>($"""SELECT pg_backend_pid() AS "Value" """).SingleAsync();
        var run = admin.PostAsync($"/clubs/{clubId}/recalculate-ratings", null);
        await factory.WaitingOnAsync(holder);
        await ScoredAsync(manager, socialId, Today, gameId, 6, 2);
        await replay.CommitAsync();

        Assert.Equal(HttpStatusCode.NoContent, (await run).StatusCode);
        Assert.Equal("A 1620, B 1380, C 1380, Lou -", await SocialRatingsAsync(manager, socialId));
    }

    [Fact]
    public async Task Only_an_Admin_can_recalculate_one_Clubs_ratings_with_the_same_result_as_the_nightly_run()
    {
        var admin = await factory.AdminClientAsync();
        var (otherId, otherManager) = await ClubAsync();
        var other = await MemberAsync(otherManager, otherId, "Pat");
        var (clubId, manager, socialId, people) = await DrawingAsync("ABC", "", ("keepScores", true));
        var gameId = await DrawnWithLouAsync(manager, socialId);
        factory.Clock.Now = London(Today, 19, 15);
        await ScoredAsync(manager, socialId, Today, gameId, 6, 2);

        var path = $"/clubs/{clubId}/recalculate-ratings";
        Assert.Equal(HttpStatusCode.Forbidden, (await manager.PostAsync(path, null)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await admin.PostAsync($"/clubs/{Guid.NewGuid()}/recalculate-ratings", null)).StatusCode);

        async Task CheckRatingsAsync()
        {
            Assert.Equal(1_564, (await WorkedOutAsync(manager, clubId))[people['A'].PlayerId]);
            Assert.Equal("A 1620, B 1380, C 1380, Lou -", await SocialRatingsAsync(manager, socialId));
        }

        for (var run = 0; run < 2; run++)
        {
            Assert.Equal(HttpStatusCode.NoContent, (await admin.PostAsync(path, null)).StatusCode);
            await CheckRatingsAsync();
            Assert.Null((await WorkedOutAsync(otherManager, otherId))[other.PlayerId]);
        }

        Assert.Equal(JobRunner.Succeeded, await WorkOutRatingsAsync());
        await CheckRatingsAsync();
        Assert.Equal(1_500, (await WorkedOutAsync(otherManager, otherId))[other.PlayerId]);
    }

    [Fact]
    public async Task Each_night_every_member_gets_a_Rating_worked_out_from_the_Clubs_League_and_Social_games_and_a_corrected_Score_changes_it()
    {
        // A, B, C and a guest, Lou, at a Social that keeps scores: one court, A and Lou against B and C in round 1.
        var (clubId, manager, socialId, people) = await DrawingAsync("ABC", "", ("keepScores", true));
        (await AddGuestAsync(manager, socialId, Today, new { name = "Lou Guest" })).EnsureSuccessStatusCode();
        await MadeDrawAsync(manager, socialId, Today);
        var round = (await DrawAsync(manager, socialId, Today)).Rounds[0];
        Assert.Equal("AL-BC", Show(round));
        // Pat beats Sid, standing in for Quin, in a League Game on the 5th. Pat had no Level then: a manager gives Pat
        // Level 2 today.
        var pat = await MemberAsync(manager, clubId, "Pat");
        var quin = await MemberAsync(manager, clubId, "Quin");
        var sid = await MemberAsync(manager, clubId, "Sid");
        var gameId = await LeagueGameAsync(manager, clubId, pat, quin);
        (await manager.PutAsJsonAsync($"/games/{gameId}/substitutes/{quin.PlayerId}", new { substituteId = sid.PlayerId }))
            .EnsureSuccessStatusCode();
        var playedOn = Iso(Today.AddDays(-6));
        (await pat.Client.PostAsJsonAsync($"/games/{gameId}/players/{pat.PlayerId}/score", new { playedOn, sets = Sets((6, 4), (6, 4)) }))
            .EnsureSuccessStatusCode();
        (await manager.PutAsJsonAsync($"/clubs/{clubId}/members/{pat.PlayerId}/level", new { level = 2 })).EnsureSuccessStatusCode();
        // Gil is at Level 4 and plays nothing; Hal has no Level and plays nothing.
        var gil = await MemberAsync(manager, clubId, "Gil", level: 4);
        var hal = await MemberAsync(manager, clubId, "Hal");

        // Until the first run, none is worked out but the letters', which the draw read.
        var before = await WorkedOutAsync(manager, clubId);
        Assert.All(new[] { pat, quin, sid, gil, hal }, person => Assert.Null(before[person.PlayerId]));

        // That evening A and Lou win, everyone at 1,500. A Social's games count half.
        factory.Clock.Now = London(Today, 19, 15);
        await ScoredAsync(manager, socialId, Today, round.Games[0].Id, 6, 2);
        Assert.Equal(JobRunner.Succeeded, await WorkOutRatingsAsync());

        // Pat's first Level counts from the game before it: Pat, from 1,300, beat Sid, from 1,500. That's singles, so it
        // counts half toward doubles, and the Social's game half again toward singles. Quin didn't play. Gil starts at
        // Level 4's. The guest has none: not a member.
        var expected = new Dictionary<Guid, int?>
        {
            [people['A'].PlayerId] = 1_564,
            [people['B'].PlayerId] = 1_436,
            [people['C'].PlayerId] = 1_436,
            [pat.PlayerId] = 1_435,
            [quin.PlayerId] = 1_500,
            [sid.PlayerId] = 1_365,
            [gil.PlayerId] = 1_700,
            [hal.PlayerId] = 1_500,
        };
        var singles = new Dictionary<Guid, int?>(expected)
        {
            [people['A'].PlayerId] = 1_533,
            [people['B'].PlayerId] = 1_467,
            [people['C'].PlayerId] = 1_467,
            [pat.PlayerId] = 1_532,
            [sid.PlayerId] = 1_268,
        };
        async Task CheckAsync()
        {
            Assert.Equal(expected.OrderBy(r => r.Key), (await WorkedOutAsync(manager, clubId)).OrderBy(r => r.Key));
            Assert.Equal(singles.OrderBy(r => r.Key), (await WorkedOutAsync(manager, clubId, GameKind.Singles)).OrderBy(r => r.Key));
        }

        await CheckAsync();

        var path = $"/clubs/{clubId}/ratings";
        var response = (await manager.GetFromJsonAsync<GetClubRatingsResponse>(path))!;
        var rows = response.Players;
        Assert.Equal(rows.Count, response.Page.Total);
        Assert.Equal(expected.Count, rows.Count);
        Assert.Equal(rows.OrderByDescending(r => r.Doubles.Rating), rows);
        var sub = Assert.Single(rows, r => r.PlayerId == sid.PlayerId);
        Assert.Equal(new ClubRatingFromResults(1_268, 1, Today.AddDays(-6)), sub.Singles);
        Assert.Equal(new ClubRatingFromResults(1_365, 0, null), sub.Doubles);
        var regular = Assert.Single(rows, r => r.PlayerId == quin.PlayerId);
        Assert.Equal(new ClubRatingFromResults(1_500, 0, null), regular.Singles);
        Assert.Equal(rows, (await (await factory.AdminClientAsync()).GetFromJsonAsync<GetClubRatingsResponse>(path))!.Players);
        Assert.Equal(HttpStatusCode.Forbidden, (await people['A'].Client.GetAsync(path)).StatusCode);

        // Members don't see it: the members' list is the Club managers'.
        Assert.Equal(HttpStatusCode.Forbidden, (await people['A'].Client.GetAsync($"/clubs/{clubId}/members")).StatusCode);

        // Sid corrects the Score: Sid won, 6–4 6–4. The next run follows it.
        var version = (await sid.Client.GetFromJsonAsync<GetGameResponse>($"/games/{gameId}"))!.Score!.Version;
        (await sid.Client.PutAsJsonAsync(
            $"/games/{gameId}/players/{sid.PlayerId}/score", new { playedOn, sets = Sets((4, 6), (4, 6)), version }))
            .EnsureSuccessStatusCode();
        Assert.Equal(JobRunner.Succeeded, await WorkOutRatingsAsync());
        (expected[sid.PlayerId], expected[pat.PlayerId]) = (1_562, 1_238);
        (singles[sid.PlayerId], singles[pat.PlayerId]) = (1_607, 1_193);
        await CheckAsync();

        Assert.Equal(JobRunner.Succeeded, await WorkOutRatingsAsync());
        await CheckAsync();
    }

    [Theory]
    [InlineData("Full", 1_620)]
    [InlineData("Half", 1_564)]
    [InlineData("None", 1_500)]
    public async Task A_Socials_games_count_by_the_weight_its_managers_set(string weight, int winner)
    {
        // A and Lou, a guest, beat B and C 6–2, everyone at 1,500.
        var (clubId, manager, socialId, people) = await DrawingAsync("ABC", "", ("keepScores", true), ("ratingWeight", weight));
        (await AddGuestAsync(manager, socialId, Today, new { name = "Lou Guest" })).EnsureSuccessStatusCode();
        await MadeDrawAsync(manager, socialId, Today);
        var round = (await DrawAsync(manager, socialId, Today)).Rounds[0];
        Assert.Equal("AL-BC", Show(round));
        factory.Clock.Now = London(Today, 19, 15);
        await ScoredAsync(manager, socialId, Today, round.Games[0].Id, 6, 2);

        Assert.Equal(JobRunner.Succeeded, await WorkOutRatingsAsync());

        var ratings = await WorkedOutAsync(manager, clubId);
        Assert.Equal(new int?[] { winner, 3_000 - winner, 3_000 - winner }, "ABC".Select(p => ratings[people[p].PlayerId]));
        var summary = (await manager.GetFromJsonAsync<GetClubRatingsResponse>($"/clubs/{clubId}/ratings"))!;
        Assert.All(summary.Players, row =>
        {
            Assert.Equal(weight == "None" ? 0 : 1, row.Doubles.Results);
            Assert.Equal(weight == "None" ? (DateOnly?)null : Today, row.Doubles.LastRatedOn);
        });
    }

    [Fact]
    public async Task A_Socials_singles_games_count_toward_the_Clubs_ratings_and_not_its_own()
    {
        var (clubId, manager, socialId, people) = await DrawingAsync("AB", "AB", ("keepScores", true), ("singles", "Only"));
        await MadeDrawAsync(manager, socialId, Today);
        var game = Assert.Single((await DrawAsync(manager, socialId, Today)).Rounds[0].Games);
        factory.Clock.Now = London(Today, 19, 15);
        await ScoredAsync(manager, socialId, Today, game.Id, 6, 2);

        Assert.Equal(JobRunner.Succeeded, await WorkOutRatingsAsync());

        // Both from 1,500: a Social's game counts half toward singles, and half of that toward doubles.
        async Task<IEnumerable<int?>> RatingsAsync(GameKind kind)
        {
            var ratings = await WorkedOutAsync(manager, clubId, kind);
            return "AB".Select(p => ratings[people[p].PlayerId]);
        }

        Assert.Equal([1_596, 1_404], await RatingsAsync(GameKind.Singles));
        Assert.Equal([1_553, 1_447], await RatingsAsync(GameKind.Doubles));
        Assert.Equal("A -, B -", await SocialRatingsAsync(manager, socialId));
    }

    [Theory]
    [InlineData(null)]
    [InlineData(2)]
    public async Task A_run_keeps_the_start_a_Level_saved_meanwhile_gave(int? before)
    {
        var (clubId, manager) = await ClubAsync();
        var mo = await MemberAsync(manager, clubId, "Mo", level: before);

        await RunDuringASaveAsync(
            $"""UPDATE "ClubMemberships" SET "Level" = 1, "WorkedOutRating" = 1100 WHERE "ClubId" = {clubId} AND "PlayerId" = {mo.PlayerId}""");

        Assert.Equal(1_100, (await WorkedOutAsync(manager, clubId))[mo.PlayerId]);
    }

    [Fact]
    public async Task A_run_rates_a_Player_with_results_whose_Level_is_saved_meanwhile()
    {
        var (clubId, manager) = await ClubAsync();
        var pat = await MemberAsync(manager, clubId, "Pat");
        var quin = await MemberAsync(manager, clubId, "Quin");
        var gameId = await LeagueGameAsync(manager, clubId, pat, quin);
        (await pat.Client.PostAsJsonAsync(
            $"/games/{gameId}/players/{pat.PlayerId}/score", new { playedOn = Iso(Today.AddDays(-6)), sets = Sets((6, 4), (6, 4)) }))
            .EnsureSuccessStatusCode();

        await RunDuringASaveAsync(
            $"""UPDATE "ClubMemberships" SET "Level" = 5 WHERE "ClubId" = {clubId} AND "PlayerId" = {pat.PlayerId}""");

        Assert.Equal(1_662, (await WorkedOutAsync(manager, clubId, GameKind.Singles))[pat.PlayerId]);
    }

    /// <summary>The run reads the members, then waits for the save, held open as another request would.</summary>
    private async Task RunDuringASaveAsync(FormattableString update)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<TennisDbContext>();
        await using var save = await db.Database.BeginTransactionAsync();
        await db.Database.ExecuteSqlAsync(update);
        var holder = await db.Database.SqlQuery<int>($"""SELECT pg_backend_pid() AS "Value" """).SingleAsync();
        var run = WorkOutRatingsAsync();
        await factory.WaitingOnAsync(holder);
        await save.CommitAsync();
        Assert.Equal(JobRunner.Succeeded, await run);
    }

    [Fact]
    public async Task A_Player_in_two_Clubs_gets_a_Rating_worked_out_in_each_from_that_Clubs_games_and_Level()
    {
        // Pat is at Level 4 at Riverside, and plays nothing there. At Hillside, with no Level, Pat beats Quin 6–4 6–4.
        var (riverside, riversideManager) = await ClubAsync();
        var (hillside, hillsideManager) = await ClubAsync();
        var pat = await MemberAsync(hillsideManager, hillside, "Pat");
        var quin = await MemberAsync(hillsideManager, hillside, "Quin");
        (await factory.AskToJoinAsync(pat.Client, riverside, pat.PlayerId)).EnsureSuccessStatusCode();
        (await riversideManager.PutAsync($"/clubs/{riverside}/members/{pat.PlayerId}/approval", null)).EnsureSuccessStatusCode();
        (await riversideManager.PutAsJsonAsync($"/clubs/{riverside}/members/{pat.PlayerId}/level", new { level = 4 })).EnsureSuccessStatusCode();
        var gameId = await LeagueGameAsync(hillsideManager, hillside, pat, quin);
        (await pat.Client.PostAsJsonAsync(
            $"/games/{gameId}/players/{pat.PlayerId}/score", new { playedOn = Iso(Today.AddDays(-6)), sets = Sets((6, 4), (6, 4)) }))
            .EnsureSuccessStatusCode();

        Assert.Equal(JobRunner.Succeeded, await WorkOutRatingsAsync());

        Assert.Equal(1_700, (await WorkedOutAsync(riversideManager, riverside))[pat.PlayerId]);
        var atHillside = await WorkedOutAsync(hillsideManager, hillside, GameKind.Singles);
        Assert.Equal((1_662, 1_338), (atHillside[pat.PlayerId], atHillside[quin.PlayerId]));
    }

    [Fact]
    public async Task Setting_a_Level_records_the_change_with_its_time_and_the_same_Level_again_records_nothing()
    {
        var (clubId, manager) = await ClubAsync();
        var ann = await MemberAsync(manager, clubId, "Ann", level: 2);

        async Task LevelAsync(int? level, DateTimeOffset at)
        {
            factory.Clock.Now = at;
            Assert.Equal(
                HttpStatusCode.NoContent,
                (await manager.PutAsJsonAsync($"/clubs/{clubId}/members/{ann.PlayerId}/level", new { level })).StatusCode);
        }

        await LevelAsync(2, start.AddHours(1));
        await LevelAsync(4, start.AddHours(2));
        await LevelAsync(null, start.AddHours(3));
        // Someone not in the Club is a 404, and nothing is recorded for them.
        Assert.Equal(
            HttpStatusCode.NotFound,
            (await manager.PutAsJsonAsync($"/clubs/{clubId}/members/{Guid.NewGuid()}/level", new { level = 3 })).StatusCode);

        List<(int? Level, DateTimeOffset? ChangedAt)> recorded = [(2, start), (4, start.AddHours(2)), (null, start.AddHours(3))];
        Assert.Equal(recorded, await LevelChangesAsync(clubId));

        // They go with the membership, as the Level does.
        (await manager.DeleteAsync($"/clubs/{clubId}/members/{ann.PlayerId}")).EnsureSuccessStatusCode();
        Assert.Empty(await LevelChangesAsync(clubId));
    }

    private async Task<List<(int? Level, DateTimeOffset? ChangedAt)>> LevelChangesAsync(Guid clubId)
    {
        using var scope = factory.Services.CreateScope();
        return [.. (await scope.ServiceProvider.GetRequiredService<TennisDbContext>().LevelChanges
            .Where(c => c.ClubId == clubId)
            .OrderBy(c => c.ChangedAt)
            .Select(c => new { c.Level, c.ChangedAt })
            .ToListAsync())
            .Select(c => (c.Level, c.ChangedAt))];
    }
}
