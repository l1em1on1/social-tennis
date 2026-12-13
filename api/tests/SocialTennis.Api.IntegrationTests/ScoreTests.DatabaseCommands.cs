using System.Data.Common;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.DependencyInjection;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Clubs.Contracts;
using SocialTennis.Api.Features.Socials.Contracts;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// How many database commands the busiest reads send, in a Club big enough that one per Player, Division, Game or
/// Social would show.
/// </summary>
public partial class ScoreTests
{
    private const int Divisions = 4;

    private const int PlayersPerDivision = 4;

    private const int AnnsLeagues = 3;

    private const int RunningSocials = 4;

    private sealed class CommandCounter : DbCommandInterceptor
    {
        private int commands;

        public int Commands => commands;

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
        var annsTeam = TeamOf(await ManagedAsync(manager, leagueId), ann.PlayerId);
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
        await AssertAtMostAsync(5, manager, $"/clubs/{clubId}/members");
        // A Match screen: its Player's, who must still be in the League's Club, and a Manager's, whose rights it asks
        // about twice.
        await AssertAtMostAsync(11, ann.Client, $"/games/{annsGame}");
        await AssertAtMostAsync(9, manager, $"/games/{annsGame}");

        // The Socials tab: each running Social's next week, with its list and its draw, in as many commands for one
        // Social as for several.
        var courtId = await CourtAsync(manager, clubId);
        await DrawnSocialAsync(manager, clubId, courtId, ann);
        var forOne = await AssertAtMostAsync(12, ann.Client, "/socials");
        for (var i = 1; i < RunningSocials; i++)
        {
            await DrawnSocialAsync(manager, clubId, courtId, ann);
        }

        Assert.Equal(forOne, await AssertAtMostAsync(12, ann.Client, "/socials"));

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
    /// A Club of 16 in one League, four to a Division, every Game of the top Division scored; and that Division's
    /// Players, Ann first.
    /// </summary>
    private async Task<(HttpClient Manager, Guid ClubId, Guid LeagueId, IReadOnlyList<(HttpClient Client, Guid PlayerId)> TopDivision)> BigClubAsync()
    {
        var (manager, clubId) = await ClubAsync();
        var leagueId = await LeagueAsync(manager, clubId, OneSetOf6);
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
        var another = await LeagueAsync(manager, clubId, OneSetOf6);
        foreach (var player in players)
        {
            (await manager.PutAsync($"/leagues/{another}/participants/{player.PlayerId}", null)).EnsureSuccessStatusCode();
        }

        await StartWithAsync(manager, another, players, [players.Count]);
    }

    private static async Task<Guid> CourtAsync(HttpClient manager, Guid clubId)
    {
        var added = await manager.PostAsJsonAsync($"/clubs/{clubId}/courts", new { number = 1, surface = "Astro", lights = false });
        added.EnsureSuccessStatusCode();
        return (await added.Content.ReadFromJsonAsync<AddClubCourtResponse>())!.Id;
    }

    /// <summary>
    /// A Social on the court, on today's weekday, its first week open and drawn: Ann and three guests on the court's
    /// doubles.
    /// </summary>
    private static async Task DrawnSocialAsync(HttpClient manager, Guid clubId, Guid courtId, (HttpClient Client, Guid PlayerId) ann)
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
        var week = $"/socials/{(await created.Content.ReadFromJsonAsync<CreateSocialResponse>())!.Id}/sessions/{Today}";
        (await ann.Client.PutAsJsonAsync($"{week}/replies/{ann.PlayerId}", new { answer = "In", happyToPlaySingles = false }))
            .EnsureSuccessStatusCode();
        for (var guest = 1; guest <= 3; guest++)
        {
            (await manager.PostAsJsonAsync($"{week}/list/guests", new { name = $"Guest {guest}" })).EnsureSuccessStatusCode();
        }

        (await manager.PutAsync($"{week}/draw", null)).EnsureSuccessStatusCode();
    }

    private static async Task StartWithAsync(
        HttpClient manager, Guid leagueId, IEnumerable<(HttpClient Client, Guid PlayerId)> players, int[] divisions)
    {
        var league = await ManagedAsync(manager, leagueId);
        await StartAsync(manager, leagueId, [.. players.Select(p => TeamOf(league, p.PlayerId))], divisions: divisions);
    }
}
