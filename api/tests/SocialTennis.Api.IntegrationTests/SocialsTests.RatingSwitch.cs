using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Features.Clubs.Contracts;
using SocialTennis.Api.Jobs;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// Here, since the nightly run works on every row there is, and these tests have a database of their own. A League
/// start's proposal is LeagueStartTests'.
/// </summary>
public partial class SocialsTests
{
    private static Task<HttpResponseMessage> SwitchAsync(HttpClient client, Guid clubId, object body) =>
        client.PutAsJsonAsync($"/clubs/{clubId}/rating-switch", body);

    private static async Task SwitchedAsync(HttpClient client, Guid clubId, bool usesWorkedOutRating) =>
        Assert.Equal(HttpStatusCode.NoContent, (await SwitchAsync(client, clubId, new { usesWorkedOutRating })).StatusCode);

    private static async Task<bool> UsesWorkedOutRatingAsync(HttpClient manager, Guid clubId) =>
        (await manager.GetFromJsonAsync<GetClubResponse>($"/clubs/{clubId}"))!.UsesWorkedOutRating;

    [Fact]
    public async Task Only_the_Clubs_managers_and_Admins_switch_it_and_it_starts_off()
    {
        var (clubId, manager) = await ClubAsync();
        var member = await MemberAsync(manager, clubId, "Mo Member");
        var admin = await factory.AdminClientAsync();
        Assert.False(await UsesWorkedOutRatingAsync(manager, clubId));

        Assert.Equal(HttpStatusCode.Forbidden, (await SwitchAsync(member.Client, clubId, new { usesWorkedOutRating = true })).StatusCode);
        Assert.False(await UsesWorkedOutRatingAsync(manager, clubId));

        await SwitchedAsync(manager, clubId, true);
        Assert.True(await UsesWorkedOutRatingAsync(manager, clubId));
        await SwitchedAsync(admin, clubId, false);
        Assert.False(await UsesWorkedOutRatingAsync(manager, clubId));

        // Left out isn't a switch back.
        Assert.Equal(["usesWorkedOutRating"], await ErrorKeysAsync(await SwitchAsync(manager, clubId, new { })));
        Assert.Equal(HttpStatusCode.NotFound, (await SwitchAsync(admin, Guid.NewGuid(), new { usesWorkedOutRating = true })).StatusCode);
    }

    [Fact]
    public async Task Switched_off_the_draw_goes_by_Level_and_on_by_the_worked_out_Rating_or_the_Levels_start_for_none_yet()
    {
        // By Level, A is the strongest and D the weakest. Worked out, D, C and B are the other way round, and A has none
        // yet: at Level 5, A counts as 2,600, the strongest again.
        var (clubId, manager) = await ClubAsync();
        var a = await MemberAsync(manager, clubId, "A", level: 5);
        var b = await MemberAsync(manager, clubId, "B", level: 4);
        var c = await MemberAsync(manager, clubId, "C", level: 3);
        var d = await MemberAsync(manager, clubId, "D", level: 2);
        await factory.WorkedOutAsync(clubId, b.PlayerId, 1_100);
        await factory.WorkedOutAsync(clubId, c.PlayerId, 1_200);
        await factory.WorkedOutAsync(clubId, d.PlayerId, 1_300);
        var created = await CreatedAsync(manager, clubId);
        foreach (var person in new[] { a, b, c, d })
        {
            await RepliedAsync(person, created.Id, Today, "In");
        }

        // Round 1 by strength: the best and the weakest against the two in the middle.
        await MadeDrawAsync(manager, created.Id, Today);
        Assert.Equal("AD-BC", (await RoundsAsync(manager, created.Id, Today))[0]);
        Assert.Equal([2_600, 2_200, 1_800, 1_400], (await InsAsync(manager, created.Id, Today)).Select(e => e.Details!.Rating));

        await SwitchedAsync(manager, clubId, true);
        await MadeDrawAsync(manager, created.Id, Today);

        // Read as a 1,000, A would be the weakest: "DA-CB".
        Assert.Equal("AB-DC", (await RoundsAsync(manager, created.Id, Today))[0]);
        Assert.Equal([2_600, 1_100, 1_200, 1_300], (await InsAsync(manager, created.Id, Today)).Select(e => e.Details!.Rating));
    }

    [Fact]
    public async Task Whoever_runs_it_sees_how_many_results_the_Rating_its_draws_go_by_is_from()
    {
        // A and B are worked out, from 9 results and 30. C isn't yet, and Lou is a guest. B also has 12 games here.
        var kept = With(Settings(), ("keepScores", true));
        var (clubId, manager, socialId, people) = await DrawingAsync("ABC", "", ("keepScores", true));
        await factory.WorkedOutAsync(clubId, people['A'].PlayerId, 1_600, results: 9);
        await factory.WorkedOutAsync(clubId, people['B'].PlayerId, 1_700, results: 30);
        await InDatabaseAsync(db => db.ClubMemberships
            .Where(m => m.ClubId == clubId && m.PlayerId == people['C'].PlayerId)
            .ExecuteUpdateAsync(set => set.SetProperty(m => m.WorkedOutRating, (int?)null)));
        await RatedInSocialAsync(clubId, socialId, (people['A'], 1_500, 9), (people['B'], 1_500, 12));
        (await AddGuestAsync(manager, socialId, Today, new { name = "Lou Guest" })).EnsureSuccessStatusCode();

        async Task<IEnumerable<int?>> ReadAsync() => (await InsAsync(manager, socialId, Today)).Select(e => e.Details!.RatingResults);

        await SwitchedAsync(manager, clubId, false);
        Assert.Equal([null, null, null, null], await ReadAsync());
        await SwitchedAsync(manager, clubId, true);
        Assert.Equal([9, 30, null, null], await ReadAsync());

        // By the Social's own, for whoever has enough games there.
        Assert.Equal(HttpStatusCode.NoContent, (await UpdateAsync(manager, socialId, With(kept, ("drawsUseSocialRating", true)))).StatusCode);
        Assert.Equal([9, 12, null, null], await ReadAsync());

        // Members don't see it.
        Assert.All(await InsAsync(people['A'].Client, socialId, Today), entry => Assert.Null(entry.Details));
    }

    [Fact]
    public async Task A_guest_is_added_with_a_Level_switched_off_or_on_and_counts_as_its_start_or_as_1000_with_none()
    {
        // A and D are members at Levels 5 and 2, worked out at 2,000 and 900. Gil, a guest at Level 3, counts as 1,800,
        // and Hal, a guest with none, as 1,000: below D by Level, above D worked out.
        var (clubId, manager) = await ClubAsync();
        var a = await MemberAsync(manager, clubId, "A", level: 5);
        var d = await MemberAsync(manager, clubId, "D", level: 2);
        await factory.WorkedOutAsync(clubId, a.PlayerId, 2_000);
        await factory.WorkedOutAsync(clubId, d.PlayerId, 900);
        var created = await CreatedAsync(manager, clubId);
        await RepliedAsync(a, created.Id, Today, "In");
        await RepliedAsync(d, created.Id, Today, "In");

        Assert.Equal(["level"], await ErrorKeysAsync(await AddGuestAsync(manager, created.Id, Today, new { name = "Gil Guest", level = 6 })));
        (await AddGuestAsync(manager, created.Id, Today, new { name = "Gil Guest", level = 3 })).EnsureSuccessStatusCode();
        (await AddGuestAsync(manager, created.Id, Today, new { name = "Hal Guest" })).EnsureSuccessStatusCode();
        await MadeDrawAsync(manager, created.Id, Today);

        // Read as none, Gil would be level with Hal, below D: "AH-DG".
        Assert.Equal("AH-GD", (await RoundsAsync(manager, created.Id, Today))[0]);
        List<(string Name, int? Level, int Rating)> guests = [("Gil Guest", 3, 1_800), ("Hal Guest", null, 1_000)];
        Assert.Equal(guests, (await InsAsync(manager, created.Id, Today)).Where(e => e.Guest).Select(e => (e.Name, e.Details!.Level, e.Details.Rating)));

        await SwitchedAsync(manager, clubId, true);
        await MadeDrawAsync(manager, created.Id, Today);

        Assert.Equal("AD-GH", (await RoundsAsync(manager, created.Id, Today))[0]);
        Assert.Equal(guests, (await InsAsync(manager, created.Id, Today)).Where(e => e.Guest).Select(e => (e.Name, e.Details!.Level, e.Details.Rating)));
    }

    [Fact]
    public async Task The_nightly_run_starts_a_guest_at_the_Level_given_on_the_week()
    {
        // As in the run's first test, A and Lou beat B and C 6–2 at a Social. The run reads the Level given on the week:
        // Lou starts at Level 3's 1,800.
        var (clubId, manager, socialId, people) = await DrawingAsync("ABC", "", ("keepScores", true));
        (await AddGuestAsync(manager, socialId, Today, new { name = "Lou Guest", level = 3 })).EnsureSuccessStatusCode();
        await MadeDrawAsync(manager, socialId, Today);
        var round = (await DrawAsync(manager, socialId, Today)).Rounds[0];
        Assert.Equal("AL-BC", Show(round));
        factory.Clock.Now = London(Today, 19, 15);
        await ScoredAsync(manager, socialId, Today, round.Games[0].Id, 6, 2);

        Assert.Equal(JobRunner.Succeeded, await WorkOutRatingsAsync());

        // A and Lou, at 1,400 on average, were expected to win 10 games in 11, so they gain 16 × 1.5 × ½ × 1/11, about 1:
        // from 1,000, as the others did, Lou would have made it 6.
        var worked = await WorkedOutAsync(manager, clubId);
        Assert.Equal((1_001, 999, 999), (worked[people['A'].PlayerId], worked[people['B'].PlayerId], worked[people['C'].PlayerId]));
    }
}
