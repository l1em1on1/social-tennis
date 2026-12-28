using System.Net;
using System.Net.Http.Json;
using SocialTennis.Api.Features.Socials.Contracts;

namespace SocialTennis.Api.IntegrationTests;

public partial class SocialsTests
{
    [Fact]
    public async Task Stats_count_each_scored_court_once_and_keep_guest_appearances_in_their_week()
    {
        var (_, manager, socialId, people) = await DrawingAsync("ABC", "", ("keepScores", true));
        var path = $"/socials/{socialId}/stats";
        var viewer = people['A'].Client;
        var outsider = await factory.CreateSignedInClientAsync();
        Assert.Equal(HttpStatusCode.NotFound, (await outsider.GetAsync(path)).StatusCode);
        Assert.Empty((await viewer.GetFromJsonAsync<GetSocialStatsResponse>(path))!.Players);

        var next = Today.AddDays(7);
        (await OpenAsync(manager, socialId, next)).EnsureSuccessStatusCode();
        foreach (var person in people.Values)
        {
            await RepliedAsync(person, socialId, next, "In");
        }

        foreach (var date in new[] { Today, next })
        {
            (await AddGuestAsync(manager, socialId, date, new { name = "Lou Guest" })).EnsureSuccessStatusCode();
            await MadeDrawAsync(manager, socialId, date);
            factory.Clock.Now = London(date, 19, 15);
            var gameId = await GameIdAsync(manager, socialId, date, 1, 1);
            await ScoredAsync(manager, socialId, date, gameId, 4, 4);
            if (date == Today)
            {
                var game = await GameAsync(manager, socialId, date, 1, 1);
                await ScoredAsync(manager, socialId, date, gameId, 6, 2, game.Score!.Version);
            }
        }

        var email = (await MeAsync(viewer)).Email;
        factory.Clock.Now = London(Today.AddDays(83), 23, 30);
        viewer = await factory.CreateSignedInClientAsync(email);
        var recent = $"{path}?recent=true";
        Assert.Equal(2, (await viewer.GetFromJsonAsync<GetSocialStatsResponse>(recent))!.Weeks);
        factory.Clock.Now = London(Today.AddDays(84), 0, 1);
        var last = (await viewer.GetFromJsonAsync<GetSocialStatsResponse>(recent))!;
        Assert.Equal((1, 1, 4), (last.Weeks, last.Results, last.Players.Count));
        Assert.All(last.Players, p => Assert.Equal((1, 4, 4), (p.Draws, p.GamesFor, p.GamesAgainst)));

        var all = (await viewer.GetFromJsonAsync<GetSocialStatsResponse>(path))!;
        Assert.Equal((2, 2, 5), (all.Weeks, all.Results, all.Players.Count));
        var own = Assert.Single(all.Players, p => p.Yours);
        Assert.Equal((2, 1, 1, 0, 10, 6), (own.Weeks, own.Wins, own.Draws, own.Losses, own.GamesFor, own.GamesAgainst));
        Assert.Equal([Today, next], all.Players.Where(p => p.Name == "Lou Guest").Select(p => p.GuestDate!.Value).Order());
    }
}
