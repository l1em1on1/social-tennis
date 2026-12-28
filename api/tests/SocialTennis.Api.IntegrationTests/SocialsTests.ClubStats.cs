using System.Net;
using System.Net.Http.Json;
using SocialTennis.Api.Features.Clubs.Contracts;

namespace SocialTennis.Api.IntegrationTests;

public partial class SocialsTests
{
    [Fact]
    public async Task Club_stats_include_private_play_for_all_members_without_showing_the_Social_or_guest()
    {
        var (clubId, manager) = await ClubAsync();
        var viewer = await MemberAsync(manager, clubId, "Viewer");
        var social = await CreatedAsync(manager, clubId, With(InvitationOnly(Settings("Secret Social")), ("keepScores", true)));
        var path = $"/clubs/{clubId}/stats";
        var (otherClub, otherManager) = await ClubAsync();
        var other = await MemberAsync(otherManager, otherClub, "Elsewhere");
        Assert.Equal(HttpStatusCode.NotFound, (await other.Client.GetAsync(path)).StatusCode);
        (await factory.AskToJoinAsync(other.Client, clubId, other.PlayerId)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.NotFound, (await other.Client.GetAsync(path)).StatusCode);
        var empty = (await viewer.Client.GetFromJsonAsync<GetClubStatsResponse>(path))!;
        Assert.Equal(0, empty.Players);

        var ann = await MemberAsync(manager, clubId, "Ann");
        foreach (var person in new[] { ann, await MemberAsync(manager, clubId, "Bob"), await MemberAsync(manager, clubId, "Cal") })
        {
            await InvitedAsync(manager, social.Id, person.PlayerId);
            await RepliedAsync(person, social.Id, Today, "In");
        }

        (await AddGuestAsync(manager, social.Id, Today, new { name = "Lou Guest" })).EnsureSuccessStatusCode();
        await MadeDrawAsync(manager, social.Id, Today);
        factory.Clock.Now = London(Today, 19, 15);
        var game = await GameIdAsync(manager, social.Id, Today, 1, 1);
        await ScoredAsync(manager, social.Id, Today, game, 4, 4);

        Assert.Equal(HttpStatusCode.NotFound, (await viewer.Client.GetAsync($"/socials/{social.Id}/stats")).StatusCode);
        var json = await viewer.Client.GetStringAsync(path);
        Assert.DoesNotContain("Secret Social", json);
        Assert.DoesNotContain("Lou Guest", json);
        Assert.DoesNotContain(social.Id.ToString(), json);
        var stats = (await viewer.Client.GetFromJsonAsync<GetClubStatsResponse>(path))!;
        Assert.Equal((3, 1, 0), (stats.Players, stats.Socials.Results, stats.Leagues.Results));
        Assert.Equal(new ClubEventTotal(null, 1), Assert.Single(stats.Socials.Events));
        Assert.All(stats.Socials.Players, p => Assert.Equal((1, 4, 4), (p.Draws, p.GamesFor, p.GamesAgainst)));
        var invited = (await ann.Client.GetFromJsonAsync<GetClubStatsResponse>(path))!;
        Assert.Equal(stats.Socials.Players, invited.Socials.Players.Select(p => p with { Yours = false }));
        Assert.Equal("Ann", Assert.Single(invited.Socials.Players, p => p.Yours).Name);

        var score = (await GameAsync(manager, social.Id, Today, 1, 1)).Score!;
        await ScoredAsync(manager, social.Id, Today, game, 6, 2, score.Version);
        var corrected = (await viewer.Client.GetFromJsonAsync<GetClubStatsResponse>(path))!;
        Assert.Equal(1, corrected.Socials.Results);
        Assert.All(corrected.Socials.Players, p => Assert.Equal(0, p.Draws));
        Assert.Equal(0, (await other.Client.GetFromJsonAsync<GetClubStatsResponse>($"/clubs/{otherClub}/stats"))!.Players);
    }
}
