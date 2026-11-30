using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Leagues.Contracts;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// Substitutes (#11): a Player of the Club stands in for a Team's regular Player in one League Game.
/// A League setting the Manager decides; who plays is one rule (<c>GameLineup</c>); and the Game
/// records who played once it has a Score.
/// </summary>
public partial class ScoreTests
{
    [Fact]
    public async Task A_new_League_allows_Substitutes_unless_the_Manager_says_not_and_they_can_change_it_after_the_start()
    {
        var game = await SinglesAsync(OneSetOf6);
        Assert.True((await ManagedAsync(game.Manager, game.LeagueId)).SubstitutesAllowed);
        var created = await game.Manager.PostAsJsonAsync($"/clubs/{game.ClubId}/leagues", new
        {
            name = "No subs",
            type = "SinglesMixed",
            structure = "Divisional",
            startDate = $"{Year}-07-01",
            endDate = $"{Year}-09-30",
            stageLength = new { count = 1, unit = "Months" },
            stageRoll = "Manual",
            scoreFormat = OneSetOf6,
            substitutesAllowed = false,
        });
        var noSubs = (await created.Content.ReadFromJsonAsync<CreateLeagueResponse>())!.Id;
        Assert.False((await ManagedAsync(game.Manager, noSubs)).SubstitutesAllowed);

        // The League has started: the Manager unticks it, and ticks it again.
        Assert.Equal(
            HttpStatusCode.NoContent,
            (await game.Manager.PutAsJsonAsync($"/leagues/{game.LeagueId}/substitutes", new { allowed = false })).StatusCode);
        Assert.False((await ManagedAsync(game.Manager, game.LeagueId)).SubstitutesAllowed);
        Assert.Equal(
            HttpStatusCode.NoContent,
            (await game.Manager.PutAsJsonAsync($"/leagues/{game.LeagueId}/substitutes", new { allowed = true })).StatusCode);
        Assert.True((await ManagedAsync(game.Manager, game.LeagueId)).SubstitutesAllowed);

        // Saying nothing isn't a no.
        Assert.Contains("allowed", (await ErrorsAsync(await game.Manager.PutAsJsonAsync($"/leagues/{game.LeagueId}/substitutes", new { }))).Keys);
        // A Player in the League can see it, so is refused rather than told it isn't there (ADR-0017).
        Assert.Equal(
            HttpStatusCode.Forbidden,
            (await game.Una.Client.PutAsJsonAsync($"/leagues/{game.LeagueId}/substitutes", new { allowed = false })).StatusCode);
    }

    /// <summary>Names a Substitute straight in the database, as nothing else would: to see what a rule does with one.</summary>
    private async Task NameInDatabaseAsync(Guid leagueId, Guid gameId, Guid replaced, Guid substitute, Guid? byUserId = null)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<TennisDbContext>();
        db.GameSubstitutes.Add(new GameSubstitute
        {
            LeagueId = leagueId,
            GameId = gameId,
            ReplacedPlayerId = replaced,
            SubstitutePlayerId = substitute,
            NamedByUserId = byUserId,
            NamedAt = start,
        });
        await db.SaveChangesAsync();
    }

    /// <summary>Who the Game records as having played: Player, Side, Team and whom they stood in for.</summary>
    private async Task<List<(Guid PlayerId, int Side, Guid TeamId, Guid? ReplacedPlayerId)>> RecordOfAsync(Guid gameId)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<TennisDbContext>();
        var rows = await db.GamesPlayed.Where(p => p.GameId == gameId).OrderBy(p => p.Side).ThenBy(p => p.PlayerId).ToListAsync();
        return [.. rows.Select(p => (p.PlayerId, p.Side, p.TeamId, p.ReplacedPlayerId))];
    }

    [Fact]
    public async Task Entering_a_Score_records_who_played_and_the_record_stands_whatever_the_Substitutes_say_later()
    {
        var game = await SinglesAsync(OneSetOf6);
        var league = await ManagedAsync(game.Manager, game.LeagueId);
        var (unaTeam, vicTeam) = (TeamOf(league, game.Una.PlayerId), TeamOf(league, game.Vic.PlayerId));
        await NameInDatabaseAsync(game.LeagueId, game.GameId, game.Una.PlayerId, game.Wes.PlayerId);

        (await SubmitAsync(game.Vic.Client, game.GameId, game.Vic.PlayerId, [Set(2, 6)])).EnsureSuccessStatusCode();

        Assert.Equal(
            [(game.Wes.PlayerId, 1, unaTeam, game.Una.PlayerId), (game.Vic.PlayerId, 2, vicTeam, null)],
            await RecordOfAsync(game.GameId));

        // Whatever happens to the Game's Substitutes afterwards (nothing in the app can: they're closed once it's scored),
        // the Game is who played it.
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<TennisDbContext>();
            await db.GameSubstitutes.Where(s => s.GameId == game.GameId).ExecuteDeleteAsync();
        }
        await NameInDatabaseAsync(game.LeagueId, game.GameId, game.Vic.PlayerId, game.Una.PlayerId);
        var seen = await GameAsync(game.Vic.Client, game.GameId);
        Assert.Equal([["Wes"], ["Vic"]], seen.Sides.Select(s => s.Players.Select(p => p.Name).ToArray()));
        Assert.Equal([game.Vic.PlayerId], seen.YourPlayerIds);
        // Vic, who played, still corrects it; Una, who didn't, still can't.
        var version = seen.Score!.Version;
        Assert.Equal(HttpStatusCode.NoContent, (await CorrectAsync(game.Vic.Client, game.GameId, game.Vic.PlayerId, version, [Set(3, 6)])).StatusCode);
        Assert.Equal(
            "not-in-game",
            await ProblemTypeAsync(await CorrectAsync(game.Una.Client, game.GameId, game.Una.PlayerId, version, [Set(6, 3)]), HttpStatusCode.Forbidden));
    }

    [Fact]
    public async Task A_Managers_recorded_Score_records_who_played_too()
    {
        var game = await SinglesAsync(OneSetOf6);
        var league = await ManagedAsync(game.Manager, game.LeagueId);

        (await game.Manager.PostAsJsonAsync($"/games/{game.GameId}/score/record", new { playedOn = Today, sets = new[] { Set(6, 1) }, retirementWinner = (int?)null }))
            .EnsureSuccessStatusCode();

        Assert.Equal(
            new[] { (game.Una.PlayerId, 1, TeamOf(league, game.Una.PlayerId), (Guid?)null), (game.Vic.PlayerId, 2, TeamOf(league, game.Vic.PlayerId), null) }
                .OrderBy(p => p.Item2).ThenBy(p => p.Item1),
            await RecordOfAsync(game.GameId));
    }

    [Fact]
    public async Task Deleting_a_Manager_who_named_a_Substitute_keeps_it_and_deleting_the_Substitute_lets_the_regular_play_again()
    {
        var game = await SinglesAsync(OneSetOf6);
        using var manager = await factory.CreateManagerClientAsync(game.ClubId);
        var managerId = await UserIdAsync(manager);
        await NameInDatabaseAsync(game.LeagueId, game.GameId, game.Una.PlayerId, game.Wes.PlayerId, managerId);

        // Who named it is a Restrict key, like who entered a Score: left in place, it would block the delete.
        Assert.Equal(HttpStatusCode.NoContent, (await DeleteUserAsync(managerId)).StatusCode);
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<TennisDbContext>();
            var named = await db.GameSubstitutes.SingleAsync(s => s.GameId == game.GameId);
            Assert.Equal((game.Wes.PlayerId, (Guid?)null), (named.SubstitutePlayerId, named.NamedByUserId));
        }
        Assert.Equal(["Wes"], (await GameAsync(game.Vic.Client, game.GameId)).Sides[0].Players.Select(p => p.Name));

        // A Former player can't play the Game, so the regular does.
        Assert.Equal(HttpStatusCode.NoContent, (await DeleteUserAsync(await UserIdAsync(game.Wes.Client))).StatusCode);
        Assert.Equal(["Una"], (await GameAsync(game.Vic.Client, game.GameId)).Sides[0].Players.Select(p => p.Name));
    }
}
