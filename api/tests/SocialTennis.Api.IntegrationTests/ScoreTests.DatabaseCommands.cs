using System.Data.Common;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.DependencyInjection;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// How many database commands the busiest reads send, in a Club big enough that one per Player, Division, Game or
/// Social would show; and how many rows a Social's reads take, when it has run long enough that one per week would.
/// </summary>
public partial class ScoreTests
{
    private const int Divisions = 4;

    private const int PlayersPerDivision = 4;

    private const int AnnsLeagues = 3;

    private const int RunningSocials = 4;

    private const int DoublesToJoin = 3;

    /// <summary>Nearly three years of weeks, each with a row of its own.</summary>
    private const int WeeksRun = 150;

    private sealed class CommandCounter : DbCommandInterceptor
    {
        private int commands;

        private long rows;

        public int Commands => commands;

        /// <summary>The rows every reader has read, counted as each closes.</summary>
        public long Rows => Interlocked.Read(ref rows);

        public override ValueTask<InterceptionResult<DbDataReader>> ReaderExecutingAsync(
            DbCommand command, CommandEventData eventData, InterceptionResult<DbDataReader> result, CancellationToken cancellationToken = default)
        {
            Interlocked.Increment(ref commands);
            return base.ReaderExecutingAsync(command, eventData, result, cancellationToken);
        }

        public override ValueTask<InterceptionResult<int>> NonQueryExecutingAsync(
            DbCommand command, CommandEventData eventData, InterceptionResult<int> result, CancellationToken cancellationToken = default)
        {
            Interlocked.Increment(ref commands);
            return base.NonQueryExecutingAsync(command, eventData, result, cancellationToken);
        }

        public override InterceptionResult DataReaderDisposing(DbCommand command, DataReaderDisposingEventData eventData, InterceptionResult result)
        {
            Interlocked.Add(ref rows, eventData.ReadCount);
            return base.DataReaderDisposing(command, eventData, result);
        }
    }

    /// <summary>
    /// The caps are what each read sends today, its sign-in check included. A change that needs another command on
    /// purpose raises its cap.
    /// </summary>
    [Fact]
    public async Task The_busiest_reads_send_no_more_database_commands_in_a_big_Club()
    {
        var (manager, clubId, leagueId, topDivision) = await BigClubAsync();
        var ann = topDivision[0];
        var annsTeam = TeamOf(await LeagueAsync(manager, leagueId), ann.PlayerId);
        var annsGame = (await LadderOfAsync(manager, leagueId)).Divisions[0].Games
            .First(g => g.FirstTeamId == annsTeam || g.SecondTeamId == annsTeam).Id;
        var counter = new CommandCounter();
        using var host = factory.WithWebHostBuilder(builder => builder.ConfigureServices(services =>
            services.ConfigureDbContext<TennisDbContext>(options => options.AddInterceptors(counter))));
        using var client = host.CreateClient();

        // Every page asks who's signed in, and what they run.
        await AssertAtMostAsync(2, ann.Client, "/auth/me");
        // Home: each League's ladder, and its Games' lineups, in as many commands for one League as for several.
        var inOne = await AssertAtMostAsync(11, ann.Client, $"/players/{ann.PlayerId}/games");
        for (var i = 1; i < AnnsLeagues; i++)
        {
            await AnotherLeagueAsync(manager, clubId, topDivision);
        }

        Assert.Equal(inOne, await AssertAtMostAsync(11, ann.Client, $"/players/{ann.PlayerId}/games"));
        await AssertAtMostAsync(8, ann.Client, $"/leagues/{leagueId}/ladder");
        // A manager's League, a Player's Leagues, and a manager's Club: its Leagues, and the Club itself. A Player's
        // Leagues list whom they could ask with in each doubles League they could join, in as many commands for one
        // such League as for several.
        await AssertAtMostAsync(12, manager, $"/leagues/{leagueId}");
        await CreateLeagueAsync(manager, clubId, "DoublesMix");
        var withOne = await AssertAtMostAsync(5, ann.Client, $"/players/{ann.PlayerId}/leagues");
        for (var i = 1; i < DoublesToJoin; i++)
        {
            await CreateLeagueAsync(manager, clubId, "DoublesMix");
        }

        Assert.Equal(withOne, await AssertAtMostAsync(5, ann.Client, $"/players/{ann.PlayerId}/leagues"));
        await AssertAtMostAsync(5, manager, $"/clubs/{clubId}/leagues");
        await AssertAtMostAsync(6, manager, $"/clubs/{clubId}");
        await AssertAtMostAsync(5, manager, $"/clubs/{clubId}/members");
        // A Match screen: its Player's, who must still be in the League's Club, and a Manager's, whose rights it asks
        // about twice.
        await AssertAtMostAsync(11, ann.Client, $"/games/{annsGame}");
        await AssertAtMostAsync(9, manager, $"/games/{annsGame}");

        // The Socials tab: each running Social's next week, with its list and its draw, in as many commands for one
        // Social as for several.
        var courtId = await CourtOneAsync(manager, clubId);
        var socialId = await DrawnSocialAsync(manager, clubId, courtId, ann);
        var forOne = await AssertAtMostAsync(12, ann.Client, "/socials");
        for (var i = 1; i < RunningSocials; i++)
        {
            await DrawnSocialAsync(manager, clubId, courtId, ann);
        }

        Assert.Equal(forOne, await AssertAtMostAsync(12, ann.Client, "/socials"));
        // The Club's list of them, and one's week, for a member and for a manager, who is told of court clashes too.
        await AssertAtMostAsync(7, ann.Client, $"/clubs/{clubId}/socials");
        await AssertAtMostAsync(12, ann.Client, $"/socials/{socialId}/sessions/{Today}");
        await AssertAtMostAsync(17, manager, $"/socials/{socialId}/sessions/{Today}");

        async Task<int> AssertAtMostAsync(int cap, HttpClient signedIn, string path)
        {
            client.DefaultRequestHeaders.Authorization = signedIn.DefaultRequestHeaders.Authorization;
            var before = counter.Commands;

            (await client.GetAsync(path)).EnsureSuccessStatusCode();

            var sent = counter.Commands - before;
            Assert.True(sent > 0 && sent <= cap, $"GET {path} sent {sent} database commands, not from 1 to its cap of {cap}.");
            return sent;
        }
    }

    /// <summary>
    /// A Social gains a row or so a week for as long as it runs. Only a page of its past weeks reads any from long ago,
    /// and that page's alone: Home, the Club's list, the Social, its week and a reply read those around now.
    /// </summary>
    [Fact]
    public async Task A_Socials_reads_take_no_more_rows_for_the_weeks_it_has_run()
    {
        var (clubId, manager) = await ClubAsync();
        var ann = await MemberAsync(manager, clubId, "Ann");
        var socialId = await DrawnSocialAsync(manager, clubId, await CourtOneAsync(manager, clubId), ann);
        var first = new DateOnly(Year, 7, 11).AddDays(-7 * WeeksRun);
        await using (var scope = factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<TennisDbContext>();
            await db.Socials.Where(s => s.Id == socialId).ExecuteUpdateAsync(set => set.SetProperty(s => s.FirstDate, first));
            db.SocialSessions.AddRange(Enumerable.Range(0, WeeksRun)
                .Select(week => new SocialSession { SocialId = socialId, Date = first.AddDays(7 * week), Note = $"Week {week + 1}" }));
            await db.SaveChangesAsync();
        }

        var counter = new CommandCounter();
        using var host = factory.WithWebHostBuilder(builder => builder.ConfigureServices(services =>
            services.ConfigureDbContext<TennisDbContext>(options => options.AddInterceptors(counter))));
        using var client = host.CreateClient();
        var week = $"/socials/{socialId}/sessions/{Today}";

        foreach (var path in new[] { "/socials", $"/clubs/{clubId}/socials", $"/socials/{socialId}", week, $"/socials/{socialId}/sessions" })
        {
            await AssertRowsAsync(ann.Client, () => client.GetAsync(path), $"GET {path}");
        }

        await AssertRowsAsync(manager, () => client.GetAsync($"{week}/addable-players"), "GET who to add");

        await AssertRowsAsync(
            ann.Client,
            () => client.PutAsJsonAsync($"{week}/replies/{ann.PlayerId}", new { answer = "Maybe", happyToPlaySingles = false }),
            "A reply");
        // A week from long ago brings its own row, and a page of past weeks its own: neither the rest.
        await AssertRowsAsync(ann.Client, () => client.GetAsync($"/socials/{socialId}/sessions/{first:yyyy-MM-dd}"), "GET its first week");
        var past = await AssertRowsAsync(
            ann.Client, () => client.GetAsync($"/socials/{socialId}/sessions?past=true&offset=100&limit=10"), "GET a page of past weeks");
        var page = (await past.Content.ReadFromJsonAsync<GetSocialSessionsResponse>())!;
        Assert.Equal((WeeksRun, 10, "Week 50"), (page.Page.Total, page.Sessions.Count, page.Sessions[0].Note));

        async Task<HttpResponseMessage> AssertRowsAsync(HttpClient signedIn, Func<Task<HttpResponseMessage>> send, string what)
        {
            client.DefaultRequestHeaders.Authorization = signedIn.DefaultRequestHeaders.Authorization;
            var before = counter.Rows;

            var response = await send();

            response.EnsureSuccessStatusCode();
            var read = counter.Rows - before;
            Assert.True(read > 0 && read < WeeksRun / 2, $"{what} read {read} rows, not fewer than half the {WeeksRun} weeks the Social has run.");
            return response;
        }
    }

    /// <summary>
    /// A Club of 16 in one League, four to a Division, every Game of the top Division scored; and that Division's
    /// Players, Ann first.
    /// </summary>
    private async Task<(HttpClient Manager, Guid ClubId, Guid LeagueId, IReadOnlyList<(HttpClient Client, Guid PlayerId)> TopDivision)> BigClubAsync()
    {
        var (clubId, manager) = await ClubAsync();
        var leagueId = await NewLeagueAsync(manager, clubId, OneSetOf6);
        var players = new List<(HttpClient Client, Guid PlayerId)>();
        for (var i = 0; i < Divisions * PlayersPerDivision; i++)
        {
            players.Add(await ParticipantAsync(manager, clubId, leagueId, i == 0 ? "Ann" : $"Player {i}"));
        }

        await StartWithAsync(manager, leagueId, players, [.. Enumerable.Repeat(PlayersPerDivision, Divisions)]);
        foreach (var game in (await LadderOfAsync(manager, leagueId)).Divisions[0].Games)
        {
            (await RecordAsync(manager, game.Id, [Set(6, 3)])).EnsureSuccessStatusCode();
        }

        return (manager, clubId, leagueId, players[..PlayersPerDivision]);
    }

    /// <summary>Another League of the Club, started with <paramref name="players"/> in one Division.</summary>
    private static async Task AnotherLeagueAsync(HttpClient manager, Guid clubId, IReadOnlyList<(HttpClient Client, Guid PlayerId)> players)
    {
        var another = await NewLeagueAsync(manager, clubId, OneSetOf6);
        foreach (var player in players)
        {
            (await manager.PutAsync($"/leagues/{another}/participants/{player.PlayerId}", null)).EnsureSuccessStatusCode();
        }

        await StartWithAsync(manager, another, players, [players.Count]);
    }

    /// <summary>
    /// A Social on the court, on today's weekday, its first week open and drawn: Ann and three guests on the court's
    /// doubles.
    /// </summary>
    private static async Task<Guid> DrawnSocialAsync(HttpClient manager, Guid clubId, Guid courtId, (HttpClient Client, Guid PlayerId) ann)
    {
        var created = await manager.PostAsJsonAsync($"/clubs/{clubId}/socials", new
        {
            name = "Summer Social",
            weekday = Weekdays.Of(new DateOnly(Year, 7, 11)).ToString(),
            startTime = "19:00",
            endTime = "21:00",
            roundMinutes = 20,
            courtIds = new[] { courtId },
            format = "FullRedraw",
            riverStart = (string?)null,
            singles = "None",
        });
        created.EnsureSuccessStatusCode();
        var socialId = (await created.Content.ReadFromJsonAsync<CreateSocialResponse>())!.Id;
        var week = $"/socials/{socialId}/sessions/{Today}";
        (await ann.Client.PutAsJsonAsync($"{week}/replies/{ann.PlayerId}", new { answer = "In", happyToPlaySingles = false }))
            .EnsureSuccessStatusCode();
        for (var guest = 1; guest <= 3; guest++)
        {
            (await manager.PostAsJsonAsync($"{week}/list/guests", new { name = $"Guest {guest}" })).EnsureSuccessStatusCode();
        }

        (await manager.PutAsync($"{week}/draw", null)).EnsureSuccessStatusCode();
        return socialId;
    }

    private static async Task StartWithAsync(
        HttpClient manager, Guid leagueId, IEnumerable<(HttpClient Client, Guid PlayerId)> players, int[] divisions)
    {
        var league = await LeagueAsync(manager, leagueId);
        await StartAsync(manager, leagueId, [.. players.Select(p => TeamOf(league, p.PlayerId))], divisions: divisions);
    }
}
