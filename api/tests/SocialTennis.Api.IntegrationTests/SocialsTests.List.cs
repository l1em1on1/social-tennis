using System.Net;
using System.Net.Http.Json;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Players.Contracts;
using SocialTennis.Api.Features.Socials.Contracts;

namespace SocialTennis.Api.IntegrationTests;

public partial class SocialsTests
{
    private static async Task<SocialSessionList> ListAsync(HttpClient client, Guid socialId, DateOnly date) =>
        (await SessionAsync(client, socialId, date)).List;

    private static async Task<IReadOnlyList<SocialListEntry>> InsAsync(HttpClient client, Guid socialId, DateOnly date)
    {
        var list = await ListAsync(client, socialId, date);
        return [.. list.Playing.Concat(list.Waiting)];
    }

    private static async Task<IReadOnlyList<string>> InNamesAsync(HttpClient client, Guid socialId, DateOnly date) =>
        [.. (await InsAsync(client, socialId, date)).Select(e => e.Name)];

    private static Task<HttpResponseMessage> AddPlayerAsync(HttpClient manager, Guid socialId, DateOnly date, Guid playerId) =>
        manager.PutAsync($"/socials/{socialId}/sessions/{Iso(date)}/list/players/{playerId}", null);

    private static Task<HttpResponseMessage> AddGuestAsync(HttpClient manager, Guid socialId, DateOnly date, object guest) =>
        manager.PostAsJsonAsync($"/socials/{socialId}/sessions/{Iso(date)}/list/guests", guest);

    private static Task<HttpResponseMessage> TakeOffAsync(HttpClient manager, Guid socialId, DateOnly date, Guid entryId) =>
        manager.DeleteAsync($"/socials/{socialId}/sessions/{Iso(date)}/list/{entryId}");

    private static Task<HttpResponseMessage> ReorderAsync(HttpClient manager, Guid socialId, DateOnly date, IEnumerable<Guid> order) =>
        manager.PutAsJsonAsync($"/socials/{socialId}/sessions/{Iso(date)}/list", new { order });

    private async Task<IReadOnlyList<Person>> InAsync(HttpClient manager, Guid clubId, Guid socialId, int count, params int[] ticking)
    {
        var people = new List<Person>();
        for (var i = 1; i <= count; i++)
        {
            var person = await MemberAsync(manager, clubId, $"Player {i:D2}");
            await RepliedAsync(person, socialId, Today, "In", singles: ticking.Contains(i));
            people.Add(person);
        }

        return people;
    }

    private static async Task<(IEnumerable<string> Outs, IEnumerable<string> NoReply)> OthersAsync(HttpClient manager, Guid socialId, DateOnly date)
    {
        var others = (await manager.GetFromJsonAsync<GetSocialOtherRepliesResponse>($"/socials/{socialId}/sessions/{Iso(date)}/other-replies"))!;
        return (others.Outs.Select(p => p.Name), others.NoReply.Select(p => p.Name));
    }

    [Fact]
    public async Task Its_manager_sees_who_is_out()
    {
        var (clubId, manager) = await ClubAsync();
        var created = await CreatedAsync(manager, clubId, Settings());
        var ann = await MemberAsync(manager, clubId, "Ann");
        var bob = await MemberAsync(manager, clubId, "Bob");
        var cat = await MemberAsync(manager, clubId, "Cat");
        // Neither follows it: nobody in particular is waited for.
        await MemberAsync(manager, clubId, "Never Replied");
        await RepliedAsync(ann, created.Id, Today, "In");
        await RepliedAsync(bob, created.Id, Today, "Maybe");
        await RepliedAsync(cat, created.Id, Today, "Out");

        var (outs, noReply) = await OthersAsync(manager, created.Id, Today);
        Assert.Equal(["Cat"], outs);
        Assert.Empty(noReply);
        Assert.Equal(
            HttpStatusCode.Forbidden, (await ann.Client.GetAsync($"/socials/{created.Id}/sessions/{Iso(Today)}/other-replies")).StatusCode);
    }

    [Fact]
    public async Task Of_an_invitation_only_Social_only_those_invited_are_waited_for()
    {
        var (clubId, manager) = await ClubAsync();
        var ann = await MemberAsync(manager, clubId, "Ann");
        await MemberAsync(manager, clubId, "Bob");
        var created = await CreatedAsync(manager, clubId, InvitationOnly());
        await InvitedAsync(manager, created.Id, ann.PlayerId);

        Assert.Equal(["Ann"], (await OthersAsync(manager, created.Id, Today)).NoReply);
        // A week that isn't open yet has nobody to wait for.
        Assert.Empty((await OthersAsync(manager, created.Id, Today.AddDays(7))).NoReply);

        await RepliedAsync(ann, created.Id, Today, "Maybe");
        Assert.Empty((await OthersAsync(manager, created.Id, Today)).NoReply);

        // Still waited for on the night, until it ends.
        var cat = await MemberAsync(manager, clubId, "Cat");
        await InvitedAsync(manager, created.Id, cat.PlayerId);
        factory.Clock.Now = London(Today, 19, 30);
        Assert.Equal(["Cat"], (await OthersAsync(manager, created.Id, Today)).NoReply);
        factory.Clock.Now = London(Today, 21, 0);
        Assert.Empty((await OthersAsync(manager, created.Id, Today)).NoReply);
    }

    [Fact]
    public async Task The_list_is_in_reply_order_and_someone_leaving_keeps_the_rest_in_order()
    {
        var (clubId, manager) = await ClubAsync();
        var created = await CreatedAsync(manager, clubId);
        var ann = await MemberAsync(manager, clubId, "Ann");
        var bob = await MemberAsync(manager, clubId, "Bob");
        var cat = await MemberAsync(manager, clubId, "Cat");
        var dan = await MemberAsync(manager, clubId, "Dan");
        foreach (var person in new[] { ann, bob, cat, dan })
        {
            await RepliedAsync(person, created.Id, Today, "In");
        }

        Assert.Equal(["Ann", "Bob", "Cat", "Dan"], await InNamesAsync(manager, created.Id, Today));

        // Bob drops out; In again, he goes to the end.
        await RepliedAsync(bob, created.Id, Today, "Out");
        Assert.Equal(["Ann", "Cat", "Dan"], await InNamesAsync(manager, created.Id, Today));
        await RepliedAsync(bob, created.Id, Today, "In");
        Assert.Equal(["Ann", "Cat", "Dan", "Bob"], await InNamesAsync(manager, created.Id, Today));

        // A Maybe is shown, never placed; In again from a Maybe is the end too. In again from In keeps one's place.
        await RepliedAsync(cat, created.Id, Today, "Maybe");
        var list = await ListAsync(manager, created.Id, Today);
        Assert.Equal(["Ann", "Dan", "Bob"], list.Waiting.Select(e => e.Name));
        Assert.Equal(["Cat"], list.Maybes.Select(e => e.Name));
        await RepliedAsync(cat, created.Id, Today, "In");
        await RepliedAsync(ann, created.Id, Today, "In");
        Assert.Equal(["Ann", "Dan", "Bob", "Cat"], await InNamesAsync(manager, created.Id, Today));
    }

    [Fact]
    public async Task The_manager_reorders_the_list_as_the_League_start_sends_its_ladder()
    {
        var (clubId, manager) = await ClubAsync();
        var created = await CreatedAsync(manager, clubId);
        var people = await InAsync(manager, clubId, created.Id, 3);
        var ins = await InsAsync(manager, created.Id, Today);

        // Player 03 up two, as two taps on its up button.
        Assert.Equal(HttpStatusCode.NoContent, (await ReorderAsync(manager, created.Id, Today, [ins[2].Id, ins[0].Id, ins[1].Id])).StatusCode);
        Assert.Equal(["Player 03", "Player 01", "Player 02"], await InNamesAsync(manager, created.Id, Today));

        // Someone new still goes to the end.
        var dee = await MemberAsync(manager, clubId, "Dee");
        await RepliedAsync(dee, created.Id, Today, "In");
        Assert.Equal(["Player 03", "Player 01", "Player 02", "Dee"], await InNamesAsync(manager, created.Id, Today));

        // The list changed since the manager saw it (Dee came), or a name is there twice: nothing moves.
        await AssertRefusedAsync(await ReorderAsync(manager, created.Id, Today, [ins[0].Id, ins[1].Id, ins[2].Id]), "list-changed");
        Assert.Equal(["order"], await ErrorKeysAsync(await ReorderAsync(manager, created.Id, Today, [ins[0].Id, ins[0].Id])));
        Assert.Equal(["Player 03", "Player 01", "Player 02", "Dee"], await InNamesAsync(manager, created.Id, Today));

        Assert.Equal(HttpStatusCode.Forbidden, (await ReorderAsync(people[0].Client, created.Id, Today, [ins[0].Id])).StatusCode);
    }

    [Fact]
    public async Task The_manager_adds_a_member_at_the_end_skipping_the_limits()
    {
        var (clubId, manager) = await ClubAsync();
        var sam = await SocialManagerAsync(manager, clubId, "Sam Social");
        var created = await CreatedAsync(sam.Client, clubId, With(Settings("Ladies' Night"), ("gender", "Female")));
        var wyn = await MemberAsync(manager, clubId, "Wyn", PlayerGender.Female);
        var max = await MemberAsync(manager, clubId, "Max", PlayerGender.Male);
        var may = await MemberAsync(manager, clubId, "May", PlayerGender.Female);
        await RepliedAsync(wyn, created.Id, Today, "In");
        await RepliedAsync(may, created.Id, Today, "Maybe");

        // Whom they could add: every member not In, by name; emails only to a manager of the Club.
        var addable = (await sam.Client.GetFromJsonAsync<GetSocialAddablePlayersResponse>(
            $"/socials/{created.Id}/sessions/{Iso(Today)}/addable-players"))!;
        Assert.Equal(["Max", "May", "Sam Social"], addable.Players.Select(p => p.Name));
        Assert.All(addable.Players, p => Assert.Null(p.Email));
        Assert.Equal(3, addable.Page.Total);
        var asClub = (await manager.GetFromJsonAsync<GetSocialAddablePlayersResponse>(
            $"/socials/{created.Id}/sessions/{Iso(Today)}/addable-players"))!;
        Assert.All(asClub.Players, p => Assert.NotNull(p.Email));

        // Max is a man, at a women's social: the manager's add skips the limit. May was a Maybe: now she's In, at the end.
        Assert.Equal(HttpStatusCode.NoContent, (await AddPlayerAsync(sam.Client, created.Id, Today, max.PlayerId)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await AddPlayerAsync(sam.Client, created.Id, Today, may.PlayerId)).StatusCode);
        Assert.Equal(["Wyn", "Max", "May"], await InNamesAsync(sam.Client, created.Id, Today));
        Assert.Equal(SocialAnswer.In, (await YourAsync(max, created.Id, Today)).Answer);

        Assert.Equal(HttpStatusCode.NoContent, (await AddPlayerAsync(sam.Client, created.Id, Today, wyn.PlayerId)).StatusCode);
        Assert.Equal(["Wyn", "Max", "May"], await InNamesAsync(sam.Client, created.Id, Today));

        // Only a member of the Club, and only by whoever runs the Social.
        var outsider = await factory.CreateSignedInClientAsync();
        var theirs = await outsider.PostAsJsonAsync("/players", new { name = "Ola Outside" });
        var theirId = (await theirs.Content.ReadFromJsonAsync<CreatePlayerResponse>())!.Id;
        Assert.Equal(HttpStatusCode.NotFound, (await AddPlayerAsync(sam.Client, created.Id, Today, theirId)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await AddPlayerAsync(wyn.Client, created.Id, Today, wyn.PlayerId)).StatusCode);

        // A week not open yet takes no names; the manager opens it first.
        await AssertRefusedAsync(await AddPlayerAsync(sam.Client, created.Id, Week(1), wyn.PlayerId), "session-not-open");
    }

    [Fact]
    public async Task The_manager_adds_a_guest_by_name_at_the_end_with_a_Level_if_known_counting_as_its_start()
    {
        var (clubId, manager) = await ClubAsync();
        var created = await CreatedAsync(manager, clubId);
        var ann = await MemberAsync(manager, clubId, "Ann");
        await RepliedAsync(ann, created.Id, Today, "In");

        var added = await AddGuestAsync(manager, created.Id, Today, new { name = "  Gus Guest " });
        Assert.Equal(HttpStatusCode.Created, added.StatusCode);
        var gusId = (await added.Content.ReadFromJsonAsync<AddGuestToSocialListResponse>())!.Id;
        (await AddGuestAsync(manager, created.Id, Today, new { name = "Gail Guest", level = 4 })).EnsureSuccessStatusCode();

        var ins = await InsAsync(manager, created.Id, Today);
        Assert.Equal(
            [("Ann", false, (Guid?)ann.PlayerId), ("Gus Guest", true, null), ("Gail Guest", true, null)],
            ins.Select(e => (e.Name, e.Guest, e.PlayerId)));
        Assert.Equal(gusId, ins[1].Id);
        // The Club goes by Level: Gus counts as 1,500, with none, and Gail at Level 4's start.
        Assert.Equal(
            [((int?)null, (PlayerGender?)null, 1_500, false), (4, null, 1_700, false)],
            ins.Skip(1).Select(e => (e.Details!.Level, e.Details.Gender, e.Details.Rating, e.Details.GenderUnset)));

        // Members see guests by name too.
        Assert.Equal(["Ann", "Gus Guest", "Gail Guest"], await InNamesAsync(ann.Client, created.Id, Today));

        Assert.Equal(["name"], await ErrorKeysAsync(await AddGuestAsync(manager, created.Id, Today, new { name = " " })));
        Assert.Equal(["name"], await ErrorKeysAsync(await AddGuestAsync(manager, created.Id, Today, new { name = new string('g', 101) })));
        Assert.Equal(["level"], await ErrorKeysAsync(await AddGuestAsync(manager, created.Id, Today, new { name = "Gil", level = 0 })));
        Assert.Equal(["level"], await ErrorKeysAsync(await AddGuestAsync(manager, created.Id, Today, new { name = "Gil", level = 6 })));
        Assert.Equal(HttpStatusCode.Forbidden, (await AddGuestAsync(ann.Client, created.Id, Today, new { name = "Ann's Friend" })).StatusCode);
    }

    [Fact]
    public async Task The_manager_takes_anyone_off_and_the_rest_keep_their_order()
    {
        var (clubId, manager) = await ClubAsync();
        var created = await CreatedAsync(manager, clubId);
        var people = await InAsync(manager, clubId, created.Id, 3);
        var may = await MemberAsync(manager, clubId, "May");
        await RepliedAsync(may, created.Id, Today, "Maybe");
        (await AddGuestAsync(manager, created.Id, Today, new { name = "Gus Guest" })).EnsureSuccessStatusCode();
        var list = await ListAsync(manager, created.Id, Today);
        var ins = list.Playing.Concat(list.Waiting).ToList();

        Assert.Equal(HttpStatusCode.NoContent, (await TakeOffAsync(manager, created.Id, Today, ins[0].Id)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await TakeOffAsync(manager, created.Id, Today, ins[3].Id)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await TakeOffAsync(manager, created.Id, Today, list.Maybes[0].Id)).StatusCode);
        list = await ListAsync(manager, created.Id, Today);
        Assert.Equal(["Player 02", "Player 03"], list.Playing.Concat(list.Waiting).Select(e => e.Name));
        Assert.Empty(list.Maybes);

        // Taken off, a Player has no reply, and may reply again, at the end. Gone already: nothing changes.
        Assert.Null((await YourAsync(people[0], created.Id, Today)).Answer);
        await RepliedAsync(people[0], created.Id, Today, "In");
        Assert.Equal(["Player 02", "Player 03", "Player 01"], await InNamesAsync(manager, created.Id, Today));
        Assert.Equal(HttpStatusCode.NoContent, (await TakeOffAsync(manager, created.Id, Today, ins[3].Id)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await TakeOffAsync(people[1].Client, created.Id, Today, ins[1].Id)).StatusCode);

        // Once the week has started, members' replies close, but its manager still changes the list, on the night, until
        // the week ends: a late guest, someone who can't stay, a member come on the day.
        factory.Clock.Now = London(Today, 19, 0);
        await AssertRefusedAsync(await ReplyAsync(people[1], created.Id, Today, "Out"), "session-started");
        var late = await MemberAsync(manager, clubId, "Late Member");
        Assert.Equal(HttpStatusCode.Created, (await AddGuestAsync(manager, created.Id, Today, new { name = "Late Guest" })).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await AddPlayerAsync(manager, created.Id, Today, late.PlayerId)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await TakeOffAsync(manager, created.Id, Today, ins[1].Id)).StatusCode);
        var started = await InsAsync(manager, created.Id, Today);
        Assert.Equal(["Player 03", "Player 01", "Late Guest", "Late Member"], started.Select(e => e.Name));
        Assert.Equal(
            HttpStatusCode.NoContent,
            (await ReorderAsync(manager, created.Id, Today, [started[3].Id, started[0].Id, started[1].Id, started[2].Id])).StatusCode);
        Assert.Equal(["Late Member", "Player 03", "Player 01", "Late Guest"], await InNamesAsync(manager, created.Id, Today));

        // Once it's been played, the list stays as it was.
        factory.Clock.Now = London(Today, 21, 0);
        var played = await InsAsync(manager, created.Id, Today);
        await AssertRefusedAsync(await TakeOffAsync(manager, created.Id, Today, played[0].Id), "session-ended");
        await AssertRefusedAsync(await AddGuestAsync(manager, created.Id, Today, new { name = "Too Late" }), "session-ended");
        await AssertRefusedAsync(await AddPlayerAsync(manager, created.Id, Today, may.PlayerId), "session-ended");
        await AssertRefusedAsync(await ReorderAsync(manager, created.Id, Today, [.. played.Select(e => e.Id).Reverse()]), "session-ended");
        Assert.Equal(["Late Member", "Player 03", "Player 01", "Late Guest"], await InNamesAsync(manager, created.Id, Today));
    }

    [Fact]
    public async Task Places_are_four_a_court_from_the_top_of_the_list_and_follow_the_weeks_courts()
    {
        var (clubId, manager) = await ClubAsync();
        var created = await CreatedAsync(manager, clubId, With(Settings(), ("courts", 2)));
        await InAsync(manager, clubId, created.Id, 10);
        var may = await MemberAsync(manager, clubId, "May");
        await RepliedAsync(may, created.Id, Today, "Maybe");

        var list = await ListAsync(manager, created.Id, Today);
        Assert.Equal(Enumerable.Range(1, 8).Select(i => $"Player {i:D2}"), list.Playing.Select(e => e.Name));
        Assert.Equal(["Player 09", "Player 10"], list.Waiting.Select(e => e.Name));
        Assert.Equal((2, 0), (list.DoublesCourts, list.SinglesCourts));
        Assert.Equal(["May"], list.Maybes.Select(e => e.Name));

        // A third court for the week leaves the two over waiting: two more fill it.
        (await EditWeekAsync(manager, created.Id, Today, With(WeekSettings(), ("courts", 3)))).EnsureSuccessStatusCode();
        list = await ListAsync(manager, created.Id, Today);
        Assert.Equal((8, 2, 2), (list.Playing.Count, list.Waiting.Count, list.DoublesCourts));

        // One court: four play, and the next six wait in order.
        (await EditWeekAsync(manager, created.Id, Today, With(WeekSettings(), ("courts", 1)))).EnsureSuccessStatusCode();
        list = await ListAsync(manager, created.Id, Today);
        Assert.Equal(4, list.Playing.Count);
        Assert.Equal(Enumerable.Range(5, 6).Select(i => $"Player {i:D2}"), list.Waiting.Select(e => e.Name));

        // Someone placed leaving moves the next one waiting up.
        var top = list.Playing[0];
        (await TakeOffAsync(manager, created.Id, Today, top.Id)).EnsureSuccessStatusCode();
        Assert.Equal(["Player 02", "Player 03", "Player 04", "Player 05"], (await ListAsync(manager, created.Id, Today)).Playing.Select(e => e.Name));
    }

    [Fact]
    public async Task Singles_only_places_two_a_court()
    {
        var (clubId, manager) = await ClubAsync();
        var created = await CreatedAsync(manager, clubId, With(Settings("Singles Night"), ("singles", "Only")));
        await InAsync(manager, clubId, created.Id, 7);

        var list = await ListAsync(manager, created.Id, Today);
        Assert.Equal((6, 1, 0, 3), (list.Playing.Count, list.Waiting.Count, list.DoublesCourts, list.SinglesCourts));
        Assert.Equal("Player 07", Assert.Single(list.Waiting).Name);
    }

    [Fact]
    public async Task Two_left_over_get_a_singles_court_where_singles_are_allowed_when_two_on_the_list_ticked_it()
    {
        var (clubId, manager) = await ClubAsync();
        var created = await CreatedAsync(manager, clubId, With(Settings("Singles Too"), ("singles", "Allowed")));
        // Six on three courts: one court of four, and two over. Players 01 and 03 ticked, at the top; the two over didn't.
        var people = await InAsync(manager, clubId, created.Id, 6, 1, 3);

        var list = await ListAsync(manager, created.Id, Today);
        Assert.Equal((6, 0, 1, 1), (list.Playing.Count, list.Waiting.Count, list.DoublesCourts, list.SinglesCourts));

        // One of the two unticks: one tick isn't enough, so the last two on the list wait.
        await RepliedAsync(people[2], created.Id, Today, "In", singles: false);
        list = await ListAsync(manager, created.Id, Today);
        Assert.Equal((4, 2, 1, 0), (list.Playing.Count, list.Waiting.Count, list.DoublesCourts, list.SinglesCourts));
        Assert.Equal(["Player 05", "Player 06"], list.Waiting.Select(e => e.Name));

        // The same six on a week of doubles only: two wait.
        await RepliedAsync(people[2], created.Id, Today, "In", singles: true);
        Assert.Equal(6, (await ListAsync(manager, created.Id, Today)).Playing.Count);
        (await EditWeekAsync(manager, created.Id, Today, WeekSettings())).EnsureSuccessStatusCode();
        Assert.Equal(4, (await ListAsync(manager, created.Id, Today)).Playing.Count);
    }

    [Fact]
    public async Task Members_see_the_list_by_name_and_those_who_run_the_Social_see_Level_gender_and_Rating()
    {
        var (clubId, manager) = await ClubAsync();
        var sam = await SocialManagerAsync(manager, clubId, "Sam Social");
        var kim = await SocialManagerAsync(manager, clubId, "Kim Social");
        var lee = await MemberAsync(manager, clubId, "Lee League");
        (await manager.PutAsync($"/clubs/{clubId}/league-managers/{lee.UserId}", null)).EnsureSuccessStatusCode();
        var created = await CreatedAsync(sam.Client, clubId);
        await CreatedAsync(kim.Client, clubId, Settings("Kim's Social"));
        var ann = await MemberAsync(manager, clubId, "Ann", PlayerGender.Female, level: 4);
        await RepliedAsync(ann, created.Id, Today, "In");

        // The Social's manager, and the Club's, see the details; never an email.
        foreach (var runs in new[] { sam.Client, manager })
        {
            var entry = Assert.Single(await InsAsync(runs, created.Id, Today));
            Assert.Equal(new SocialListDetails(4, PlayerGender.Female, 1_700, null, 0, false), entry.Details);
            Assert.DoesNotContain("@", await runs.GetStringAsync($"/socials/{created.Id}/sessions/{Iso(Today)}"));
        }

        // A member, another Social's manager and a League manager see names alone.
        foreach (var sees in new[] { ann.Client, kim.Client, lee.Client })
        {
            var entry = Assert.Single(await InsAsync(sees, created.Id, Today));
            Assert.Equal(("Ann", (SocialListDetails?)null), (entry.Name, entry.Details));
        }

        // A League manager who has left the Club is refused, and an outsider is told nothing is there.
        (await lee.Client.DeleteAsync($"/players/{lee.PlayerId}/clubs/{clubId}")).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Forbidden, (await lee.Client.GetAsync($"/socials/{created.Id}/sessions/{Iso(Today)}")).StatusCode);
        var outsider = await factory.CreateSignedInClientAsync();
        Assert.Equal(HttpStatusCode.NotFound, (await outsider.GetAsync($"/socials/{created.Id}/sessions/{Iso(Today)}")).StatusCode);
    }
}
