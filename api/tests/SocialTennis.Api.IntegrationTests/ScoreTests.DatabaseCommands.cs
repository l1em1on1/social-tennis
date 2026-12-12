using System.Data.Common;
using Microsoft.AspNetCore.Hosting;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.DependencyInjection;
using SocialTennis.Api.Data;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// How many database commands the busiest reads send, in a Club big enough that one per Player, Division or Game
/// would show.
/// </summary>
public partial class ScoreTests
{
    private const int Divisions = 4;

    private const int PlayersPerDivision = 4;

    private const int AnnsLeagues = 3;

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
        var (manager, clubId, leagueId, ann) = await BigClubAsync();
        var annsTeam = TeamOf(await ManagedAsync(manager, leagueId), ann.PlayerId);
        var annsGame = (await LadderOfAsync(manager, leagueId)).Divisions[0].Games
            .First(g => g.FirstTeamId == annsTeam || g.SecondTeamId == annsTeam).Id;
        var counter = new CommandCounter();
        using var host = factory.WithWebHostBuilder(builder => builder.ConfigureServices(services =>
            services.ConfigureDbContext<TennisDbContext>(options => options.AddInterceptors(counter))));
        using var client = host.CreateClient();

        // Every page asks who's signed in, and what they run.
        await AssertAtMostAsync(2, ann.Client, "/auth/me");
        await AssertAtMostAsync(34, ann.Client, $"/players/{ann.PlayerId}/games");
        await AssertAtMostAsync(10, ann.Client, $"/leagues/{leagueId}/ladder");
        await AssertAtMostAsync(5, manager, $"/clubs/{clubId}/members");
        // A Match screen: its Player's, who must still be in the League's Club, and a Manager's, whose rights it asks
        // about twice.
        await AssertAtMostAsync(12, ann.Client, $"/games/{annsGame}");
        await AssertAtMostAsync(10, manager, $"/games/{annsGame}");

        async Task AssertAtMostAsync(int cap, HttpClient signedIn, string path)
        {
            client.DefaultRequestHeaders.Authorization = signedIn.DefaultRequestHeaders.Authorization;
            var before = counter.Commands;

            (await client.GetAsync(path)).EnsureSuccessStatusCode();

            var sent = counter.Commands - before;
            Assert.True(sent > 0 && sent <= cap, $"GET {path} sent {sent} database commands, not from 1 to its cap of {cap}.");
        }
    }

    /// <summary>
    /// A Club of 16 in one League, four to a Division, every Game of the top Division scored; its first Player, Ann,
    /// is in two more.
    /// </summary>
    private async Task<(HttpClient Manager, Guid ClubId, Guid LeagueId, (HttpClient Client, Guid PlayerId) Ann)> BigClubAsync()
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

        var topDivision = players[..PlayersPerDivision];
        for (var i = 1; i < AnnsLeagues; i++)
        {
            var another = await LeagueAsync(manager, clubId, OneSetOf6);
            foreach (var player in topDivision)
            {
                (await manager.PutAsync($"/leagues/{another}/participants/{player.PlayerId}", null)).EnsureSuccessStatusCode();
            }

            await StartWithAsync(manager, another, topDivision, [PlayersPerDivision]);
        }

        return (manager, clubId, leagueId, players[0]);
    }

    private static async Task StartWithAsync(
        HttpClient manager, Guid leagueId, IEnumerable<(HttpClient Client, Guid PlayerId)> players, int[] divisions)
    {
        var league = await ManagedAsync(manager, leagueId);
        await StartAsync(manager, leagueId, [.. players.Select(p => TeamOf(league, p.PlayerId))], divisions: divisions);
    }
}
