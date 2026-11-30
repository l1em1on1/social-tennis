using System.Net;
using System.Net.Http.Json;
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
}
