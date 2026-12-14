using System.Net;
using System.Net.Http.Json;
using SocialTennis.Api.Features.Clubs.Contracts;
using SocialTennis.Api.Features.Socials.Contracts;
using SocialTennis.Api.Jobs;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// A Club's switch to the Rating worked out from results (ADR-0044): who sets it, and what a Social's draw and list read
/// with it off and on, a guest's Level included. A League start's proposal is <c>LeagueStartTests</c>'. Here, beside the
/// worked-out Rating's tests, since the nightly run works on every row there is, and these tests have a database of
/// their own.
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
    public async Task Switched_off_the_draw_reads_the_typed_Rating_and_on_the_worked_out_one_or_the_Levels_start_for_none_yet()
    {
        // Typed, A is the strongest and D the weakest. Worked out, D, C and B are the other way round, and A has none
        // yet: at Level 2, A counts as 1,400, the strongest again.
        var (clubId, manager) = await ClubAsync();
        var a = await MemberAsync(manager, clubId, "A", level: 2, rating: 50);
        var b = await MemberAsync(manager, clubId, "B", rating: 40);
        var c = await MemberAsync(manager, clubId, "C", rating: 30);
        var d = await MemberAsync(manager, clubId, "D", rating: 20);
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
        Assert.Equal([50, 40, 30, 20], (await InsAsync(manager, created.Id, Today)).Select(e => e.Details!.Rating));

        await SwitchedAsync(manager, clubId, true);
        await MadeDrawAsync(manager, created.Id, Today);

        // Read as a 1,000, A would be the weakest: "DA-CB".
        Assert.Equal("AB-DC", (await RoundsAsync(manager, created.Id, Today))[0]);
        Assert.Equal([1_400, 1_100, 1_200, 1_300], (await InsAsync(manager, created.Id, Today)).Select(e => e.Details!.Rating));
    }

    [Fact]
    public async Task Switched_on_a_guest_is_added_with_a_Level_and_counts_as_its_start_or_as_1000_with_none()
    {
        // A and D are members, worked out at 2,000 and 900. Gil, a guest at Level 3, counts as 1,800, and Hal, a guest
        // with none, as 1,000, above D. Read by their typed Ratings, of 1, both guests would be the weakest.
        var (clubId, manager) = await ClubAsync();
        var a = await MemberAsync(manager, clubId, "A");
        var d = await MemberAsync(manager, clubId, "D");
        await factory.WorkedOutAsync(clubId, a.PlayerId, 2_000);
        await factory.WorkedOutAsync(clubId, d.PlayerId, 900);
        var created = await CreatedAsync(manager, clubId);
        await RepliedAsync(a, created.Id, Today, "In");
        await RepliedAsync(d, created.Id, Today, "In");
        var addable = $"/socials/{created.Id}/sessions/{Iso(Today)}/addable-players";
        Assert.False((await manager.GetFromJsonAsync<GetSocialAddablePlayersResponse>(addable))!.UsesWorkedOutRating);

        await SwitchedAsync(manager, clubId, true);
        // The guest's form asks for a Level now.
        Assert.True((await manager.GetFromJsonAsync<GetSocialAddablePlayersResponse>(addable))!.UsesWorkedOutRating);
        Assert.Equal(["level"], await ErrorKeysAsync(await AddGuestAsync(manager, created.Id, Today, new { name = "Gil Guest", level = 6 })));
        (await AddGuestAsync(manager, created.Id, Today, new { name = "Gil Guest", level = 3 })).EnsureSuccessStatusCode();
        (await AddGuestAsync(manager, created.Id, Today, new { name = "Hal Guest" })).EnsureSuccessStatusCode();
        await MadeDrawAsync(manager, created.Id, Today);

        Assert.Equal("AD-GH", (await RoundsAsync(manager, created.Id, Today))[0]);
        List<(string Name, int? Level, int Rating)> guests = [("Gil Guest", 3, 1_800), ("Hal Guest", null, 1_000)];
        Assert.Equal(guests, (await InsAsync(manager, created.Id, Today)).Where(e => e.Guest).Select(e => (e.Name, e.Details!.Level, e.Details.Rating)));

        // Switched back off, Gil's Level stays with him, unread: everyone counts as the 1 typed for them, with no Level,
        // and the list's order decides. Read, it would put Gil at the top.
        await SwitchedAsync(manager, clubId, false);
        await MadeDrawAsync(manager, created.Id, Today);

        Assert.Equal("AH-DG", (await RoundsAsync(manager, created.Id, Today))[0]);
        List<(string Name, int? Level, int Rating)> off = [("Gil Guest", null, 1), ("Hal Guest", null, 1)];
        Assert.Equal(off, (await InsAsync(manager, created.Id, Today)).Where(e => e.Guest).Select(e => (e.Name, e.Details!.Level, e.Details.Rating)));
    }

    [Fact]
    public async Task The_nightly_run_starts_a_guest_at_the_Level_given_on_the_week()
    {
        // As in the run's first test, A and Lou beat B and C 6–2 at a Social. The switch is off, so the draw reads Lou's
        // typed 1, but the run reads the Level kept: Lou starts at Level 3's 1,800.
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
