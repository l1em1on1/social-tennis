using System.Net;
using System.Net.Http.Json;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Players.Contracts;
using SocialTennis.Api.Features.Socials.Contracts;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// Replies to a Social's weeks (#15, ADR-0038): each of a member's Players replies In, Maybe or Out to an open week,
/// until it starts, and changes it; each week starts empty; and the Social's limits keep some Players from replying
/// In or Maybe themselves. The list the replies make is <c>SocialsTests.List.cs</c>.
/// </summary>
public partial class SocialsTests
{
    private static Task<HttpResponseMessage> ReplyAsync(Person person, Guid socialId, DateOnly date, string answer, bool singles = false) =>
        ReplyAsync(person.Client, person.PlayerId, socialId, date, answer, singles);

    private static Task<HttpResponseMessage> ReplyAsync(
        HttpClient client, Guid playerId, Guid socialId, DateOnly date, string answer, bool singles = false) =>
        client.PutAsJsonAsync(
            $"/socials/{socialId}/sessions/{Iso(date)}/replies/{playerId}", new { answer, happyToPlaySingles = singles });

    private static async Task RepliedAsync(Person person, Guid socialId, DateOnly date, string answer, bool singles = false) =>
        Assert.Equal(HttpStatusCode.NoContent, (await ReplyAsync(person, socialId, date, answer, singles)).StatusCode);

    /// <summary>The caller's own Players on a week: each one's answer, singles tick and what keeps them out.</summary>
    private static async Task<IReadOnlyList<SocialSessionPlayer>> YoursAsync(HttpClient client, Guid socialId, DateOnly date) =>
        (await SessionAsync(client, socialId, date)).YourPlayers;

    private static async Task<SocialSessionPlayer> YourAsync(Person person, Guid socialId, DateOnly date) =>
        (await YoursAsync(person.Client, socialId, date)).Single(p => p.PlayerId == person.PlayerId);

    private static async Task AssertRefusedAsync(HttpResponseMessage response, string type)
    {
        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        Assert.Equal(type, await ProblemTypeAsync(response));
    }

    [Fact]
    public async Task A_member_replies_in_maybe_or_out_to_the_open_week_and_changes_it()
    {
        var (clubId, manager) = await ClubAsync();
        var ann = await MemberAsync(manager, clubId, "Ann Reply");
        var created = await CreatedAsync(manager, clubId);
        Assert.Equal(
            [(ann.PlayerId, "Ann Reply", (SocialAnswer?)null, false, (SocialLimit?)null)],
            (await YoursAsync(ann.Client, created.Id, Today)).Select(p => (p.PlayerId, p.Name, p.Answer, p.HappyToPlaySingles, p.KeptOutBy)));

        await RepliedAsync(ann, created.Id, Today, "In");
        Assert.Equal(SocialAnswer.In, (await YourAsync(ann, created.Id, Today)).Answer);
        // On the list, but one In alone can't fill a court of four: she waits.
        var list = await ListAsync(manager, created.Id, Today);
        Assert.Empty(list.Playing);
        Assert.Equal(["Ann Reply"], list.Waiting.Select(e => e.Name));

        await RepliedAsync(ann, created.Id, Today, "Maybe");
        list = await ListAsync(manager, created.Id, Today);
        Assert.Empty(list.Playing.Concat(list.Waiting));
        Assert.Equal(["Ann Reply"], list.Maybes.Select(e => e.Name));

        await RepliedAsync(ann, created.Id, Today, "Out");
        Assert.Equal(SocialAnswer.Out, (await YourAsync(ann, created.Id, Today)).Answer);
        list = await ListAsync(manager, created.Id, Today);
        Assert.Empty(list.Playing.Concat(list.Waiting).Concat(list.Maybes));

        // Not an answer there is: a name doesn't bind, and a number is checked.
        Assert.Equal(HttpStatusCode.BadRequest, (await ReplyAsync(ann, created.Id, Today, "Perhaps")).StatusCode);
        Assert.Equal(["answer"], await ErrorKeysAsync(await ann.Client.PutAsJsonAsync(
            $"/socials/{created.Id}/sessions/{Iso(Today)}/replies/{ann.PlayerId}", new { answer = 9 })));
    }

    [Fact]
    public async Task Each_Player_a_User_holds_replies_for_themselves()
    {
        var (clubId, manager) = await ClubAsync();
        var parent = await MemberAsync(manager, clubId, "Pat Parent");
        var created = await parent.Client.PostAsJsonAsync("/players", new { name = "Kit Child" });
        var childId = (await created.Content.ReadFromJsonAsync<CreatePlayerResponse>())!.Id;
        (await factory.AskToJoinAsync(parent.Client, clubId, childId)).EnsureSuccessStatusCode();
        (await manager.PutAsync($"/clubs/{clubId}/members/{childId}/approval", null)).EnsureSuccessStatusCode();
        var social = await CreatedAsync(manager, clubId);

        await RepliedAsync(parent, social.Id, Today, "Maybe");
        Assert.Equal(HttpStatusCode.NoContent, (await ReplyAsync(parent.Client, childId, social.Id, Today, "In")).StatusCode);

        Assert.Equal(
            [("Kit Child", (SocialAnswer?)SocialAnswer.In), ("Pat Parent", SocialAnswer.Maybe)],
            (await YoursAsync(parent.Client, social.Id, Today)).Select(p => (p.Name, p.Answer)).OrderBy(p => p.Name));
    }

    [Fact]
    public async Task Each_week_starts_empty()
    {
        var (clubId, manager) = await ClubAsync();
        var ann = await MemberAsync(manager, clubId, "Ann Reply");
        var created = await CreatedAsync(manager, clubId);
        (await OpenAsync(manager, created.Id, Week(1))).EnsureSuccessStatusCode();

        await RepliedAsync(ann, created.Id, Today, "In");

        Assert.Null((await YourAsync(ann, created.Id, Week(1))).Answer);
        Assert.Empty(await InsAsync(manager, created.Id, Week(1)));
    }

    [Fact]
    public async Task Replies_are_taken_while_a_week_is_open_until_it_starts()
    {
        var (clubId, manager) = await ClubAsync();
        var ann = await MemberAsync(manager, clubId, "Ann Reply");
        var created = await CreatedAsync(manager, clubId);

        // Next week isn't open yet, and a cancelled week takes none.
        await AssertRefusedAsync(await ReplyAsync(ann, created.Id, Week(1), "In"), "session-not-open");
        (await CancelAsync(manager, created.Id, Week(2))).EnsureSuccessStatusCode();
        await AssertRefusedAsync(await ReplyAsync(ann, created.Id, Week(2), "In"), "session-off");

        await RepliedAsync(ann, created.Id, Today, "In");
        factory.Clock.Now = London(Today, 18, 59);
        await RepliedAsync(ann, created.Id, Today, "Maybe");

        // From the start, the reply stands as it was.
        factory.Clock.Now = London(Today, 19, 0);
        await AssertRefusedAsync(await ReplyAsync(ann, created.Id, Today, "In"), "session-started");
        Assert.Equal(SocialAnswer.Maybe, (await YourAsync(ann, created.Id, Today)).Answer);

        // A week that isn't one is nothing to reply to.
        Assert.Equal(HttpStatusCode.NotFound, (await ReplyAsync(ann, created.Id, Today.AddDays(1), "In")).StatusCode);
    }

    [Fact]
    public async Task Only_a_member_replies_for_a_Player_they_hold()
    {
        var (clubId, manager) = await ClubAsync();
        var ann = await MemberAsync(manager, clubId, "Ann Reply");
        var bob = await MemberAsync(manager, clubId, "Bob Reply");
        var created = await CreatedAsync(manager, clubId);

        // Someone else's Player, or one that isn't there.
        Assert.Equal(HttpStatusCode.NotFound, (await ReplyAsync(ann.Client, bob.PlayerId, created.Id, Today, "In")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await ReplyAsync(ann.Client, Guid.NewGuid(), created.Id, Today, "In")).StatusCode);

        // A Player who has asked to join the Club, or who left it, isn't a member.
        var asking = await factory.CreateSignedInClientAsync();
        var asked = await asking.PostAsJsonAsync("/players", new { name = "Ash Asking" });
        var askingId = (await asked.Content.ReadFromJsonAsync<CreatePlayerResponse>())!.Id;
        (await factory.AskToJoinAsync(asking, clubId, askingId)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.NotFound, (await ReplyAsync(asking, askingId, created.Id, Today, "In")).StatusCode);
        (await bob.Client.DeleteAsync($"/players/{bob.PlayerId}/clubs/{clubId}")).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.NotFound, (await ReplyAsync(bob, created.Id, Today, "In")).StatusCode);

        // An outsider's Player, for a Social they can't see.
        var outsider = await factory.CreateSignedInClientAsync();
        var theirs = await outsider.PostAsJsonAsync("/players", new { name = "Ola Outside" });
        var theirId = (await theirs.Content.ReadFromJsonAsync<CreatePlayerResponse>())!.Id;
        Assert.Equal(HttpStatusCode.NotFound, (await ReplyAsync(outsider, theirId, created.Id, Today, "In")).StatusCode);

        // Their own, then: the only name on the list.
        await RepliedAsync(ann, created.Id, Today, "In");
        Assert.Equal(["Ann Reply"], await InNamesAsync(manager, created.Id, Today));
    }

    [Fact]
    public async Task Happy_to_play_singles_is_for_a_week_with_singles()
    {
        var (clubId, manager) = await ClubAsync();
        var ann = await MemberAsync(manager, clubId, "Ann Reply");
        var doubles = await CreatedAsync(manager, clubId, Settings("Doubles Night"));
        var allowed = await CreatedAsync(manager, clubId, With(Settings("Singles Too"), ("singles", "Allowed")));
        var only = await CreatedAsync(manager, clubId, With(Settings("Singles Night"), ("singles", "Only")));

        Assert.Equal(["happyToPlaySingles"], await ErrorKeysAsync(await ReplyAsync(ann, doubles.Id, Today, "In", singles: true)));
        await RepliedAsync(ann, doubles.Id, Today, "In");

        await RepliedAsync(ann, only.Id, Today, "In", singles: true);
        await RepliedAsync(ann, allowed.Id, Today, "Maybe", singles: true);
        Assert.True((await YourAsync(ann, allowed.Id, Today)).HappyToPlaySingles);
        Assert.True(Assert.Single((await ListAsync(ann.Client, allowed.Id, Today)).Maybes).HappyToPlaySingles);

        // Out leaves it unticked.
        await RepliedAsync(ann, allowed.Id, Today, "Out", singles: true);
        Assert.False((await YourAsync(ann, allowed.Id, Today)).HappyToPlaySingles);
    }

    [Fact]
    public async Task A_Level_range_keeps_out_a_Player_outside_it_or_with_no_Level()
    {
        var (clubId, manager) = await ClubAsync();
        var low = await MemberAsync(manager, clubId, "Lou Low", level: 2);
        var none = await MemberAsync(manager, clubId, "Nia None");
        var fits = await MemberAsync(manager, clubId, "Fay Fits", level: 3);
        var created = await CreatedAsync(manager, clubId, With(Settings("Levels 3 to 5"), ("minLevel", 3), ("maxLevel", 5)));

        await AssertRefusedAsync(await ReplyAsync(low, created.Id, Today, "In"), "outside-levels");
        await AssertRefusedAsync(await ReplyAsync(low, created.Id, Today, "Maybe"), "outside-levels");
        await AssertRefusedAsync(await ReplyAsync(none, created.Id, Today, "In"), "no-level");
        await RepliedAsync(fits, created.Id, Today, "In");

        // They still see it, who it's for, and why they can't reply; and they may say they're out.
        var social = await SocialAsync(low.Client, created.Id);
        Assert.Equal(((int?)3, (int?)5), (social.MinLevel, social.MaxLevel));
        Assert.Equal(SocialLimit.Levels, (await YourAsync(low, created.Id, Today)).KeptOutBy);
        Assert.Equal(SocialLimit.NoLevel, (await YourAsync(none, created.Id, Today)).KeptOutBy);
        Assert.Null((await YourAsync(fits, created.Id, Today)).KeptOutBy);
        await RepliedAsync(low, created.Id, Today, "Out");

        Assert.Equal(["Fay Fits"], await InNamesAsync(manager, created.Id, Today));
    }

    [Fact]
    public async Task A_gender_limit_keeps_out_the_other_gender_and_lets_an_unset_one_reply_marked_for_the_manager()
    {
        var (clubId, manager) = await ClubAsync();
        var man = await MemberAsync(manager, clubId, "Max Male", PlayerGender.Male);
        var woman = await MemberAsync(manager, clubId, "Wyn Woman", PlayerGender.Female);
        var unset = await MemberAsync(manager, clubId, "Uri Unset");
        var created = await CreatedAsync(manager, clubId, With(Settings("Ladies' Night"), ("gender", "Female")));

        await AssertRefusedAsync(await ReplyAsync(man, created.Id, Today, "In"), "other-gender");
        Assert.Equal(SocialLimit.Gender, (await YourAsync(man, created.Id, Today)).KeptOutBy);
        await RepliedAsync(woman, created.Id, Today, "In");
        await RepliedAsync(unset, created.Id, Today, "In");
        Assert.Null((await YourAsync(unset, created.Id, Today)).KeptOutBy);

        // The manager sees whose gender isn't set; members see names alone.
        Assert.Equal(
            [("Wyn Woman", (PlayerGender?)PlayerGender.Female, false), ("Uri Unset", null, true)],
            (await InsAsync(manager, created.Id, Today)).Select(e => (e.Name, e.Details!.Gender, e.Details.GenderUnset)));
        Assert.All(await InsAsync(woman.Client, created.Id, Today), e => Assert.Null(e.Details));
    }

    [Fact]
    public async Task A_Player_the_manager_added_past_a_limit_keeps_their_place_and_may_say_theyre_out()
    {
        var (clubId, manager) = await ClubAsync();
        var low = await MemberAsync(manager, clubId, "Lou Low", level: 2);
        var created = await CreatedAsync(
            manager, clubId, With(Settings("Levels 3 to 5"), ("minLevel", 3), ("maxLevel", 5), ("singles", "Allowed")));
        Assert.Equal(HttpStatusCode.NoContent, (await AddPlayerAsync(manager, created.Id, Today, low.PlayerId)).StatusCode);

        // The answer they have stands, ticking singles too; a new one In or Maybe is the limit's.
        await RepliedAsync(low, created.Id, Today, "In", singles: true);
        var kept = await YourAsync(low, created.Id, Today);
        Assert.Equal((SocialAnswer.In, true, SocialLimit.Levels), (kept.Answer, kept.HappyToPlaySingles, kept.KeptOutBy));
        await AssertRefusedAsync(await ReplyAsync(low, created.Id, Today, "Maybe"), "outside-levels");
        await RepliedAsync(low, created.Id, Today, "Out");
        await AssertRefusedAsync(await ReplyAsync(low, created.Id, Today, "In"), "outside-levels");
    }

    [Fact]
    public async Task A_change_to_the_limits_keeps_the_replies_already_made()
    {
        var (clubId, manager) = await ClubAsync();
        var man = await MemberAsync(manager, clubId, "Max Male", PlayerGender.Male);
        var created = await CreatedAsync(manager, clubId);
        await RepliedAsync(man, created.Id, Today, "In");

        Assert.Equal(HttpStatusCode.NoContent, (await UpdateAsync(manager, created.Id, With(Settings(), ("gender", "Female")))).StatusCode);

        Assert.Equal(["Max Male"], await InNamesAsync(manager, created.Id, Today));
        Assert.Equal(SocialLimit.Gender, (await YourAsync(man, created.Id, Today)).KeptOutBy);
    }
}
