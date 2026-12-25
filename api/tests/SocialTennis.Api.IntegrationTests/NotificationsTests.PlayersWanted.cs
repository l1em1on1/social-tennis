using System.Net;
using System.Net.Http.Json;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>A call for players: who hears, when it can go, and how soon again.</summary>
public partial class NotificationsTests
{
    private static string WantedTitle(DateOnly date) => $"Secret Social needs players: {When(date.Month, date.Day)}";

    private static Task<HttpResponseMessage> CallAsync(Weekly weekly, DateOnly? date = null, HttpClient? by = null) =>
        (by ?? weekly.Social.Manager).PostAsync($"{weekly.PathOf(date ?? weekly.Date)}/calls", null);

    private static async Task AssertCallRefusedAsync(HttpResponseMessage answer, RefusalCode code)
    {
        Assert.Equal(HttpStatusCode.Conflict, answer.StatusCode);
        Assert.Equal(code, (await answer.Content.ReadFromJsonAsync<RefusalProblem>())!.Type);
    }

    [Fact]
    public async Task A_call_for_players_tells_those_who_said_maybe_or_nothing_and_not_whoever_called()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel);
        var weekly = await WeeklyAsync(factory);
        var (manager, clubId) = (weekly.Social.Manager, weekly.Social.ClubId);
        var ann = await MemberAsync(factory, manager, clubId, "Ann");
        var bob = await MemberAsync(factory, manager, clubId, "Bob");
        var cat = await MemberAsync(factory, manager, clubId, "Cat");
        var dan = await MemberAsync(factory, manager, clubId, "Dan");
        var eve = await MemberAsync(factory, manager, clubId, "Eve");
        var moe = await MemberAsync(factory, manager, clubId, "Moe");
        await factory.MakeManagerAsync(moe.Client, clubId);
        (await ReplyAsync(weekly, bob, "Maybe")).EnsureSuccessStatusCode();
        (await ReplyAsync(weekly, cat, "In")).EnsureSuccessStatusCode();
        (await ReplyAsync(weekly, dan, "Out")).EnsureSuccessStatusCode();
        (await SetSocialSwitchAsync(weekly, eve.Client, false)).EnsureSuccessStatusCode();

        Assert.Equal(HttpStatusCode.NoContent, (await CallAsync(weekly, by: moe.Client)).StatusCode);
        await factory.DisposeAsync();

        var (message, told) = Assert.Single(channel.Deliveries);
        Assert.Equal(new[] { ann.UserId, bob.UserId }.Order(), UsersOf(told).Order());
        Assert.Equal(WantedTitle(weekly.Date), message.Title);
        Assert.Equal([$"Can you play? It's at {weekly.Social.ClubName}. See the times, and say if you're in."], message.Lines);
    }

    [Fact]
    public async Task A_call_goes_only_to_those_invited_to_an_invitation_only_Social()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel);
        var weekly = await WeeklyAsync(factory);
        await MemberAsync(factory, weekly.Social.Manager, weekly.Social.ClubId, "Ann");
        var bob = await MemberAsync(factory, weekly.Social.Manager, weekly.Social.ClubId, "Bob");
        await ChangeSocialAsync(weekly, settings => settings["invitationOnly"] = true);
        (await weekly.Social.Manager.PutAsync($"/socials/{weekly.Social.SocialId}/invitations/{bob.PlayerId}", null)).EnsureSuccessStatusCode();

        (await CallAsync(weekly)).EnsureSuccessStatusCode();
        await factory.DisposeAsync();

        Assert.Equal([bob.UserId], UsersOf(Assert.Single(channel.Deliveries, d => d.Message.Title == WantedTitle(weekly.Date)).Recipients));
    }

    [Fact]
    public async Task A_call_goes_once_in_a_few_hours_whoever_calls_and_the_opening_is_no_news_after_it()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel) { Openings = true };
        var weekly = await WeeklyAsync(factory);
        channel.OnlySocialId = weekly.Social.SocialId;
        var ann = await MemberAsync(factory, weekly.Social.Manager, weekly.Social.ClubId, "Ann");
        var moe = await MemberAsync(factory, weekly.Social.Manager, weekly.Social.ClubId, "Moe");
        await factory.MakeManagerAsync(moe.Client, weekly.Social.ClubId);

        async Task<bool> CalledLatelyAsync(Member by) =>
            (await by.Client.GetFromJsonAsync<GetSocialSessionResponse>(weekly.Path))!.CalledLately;

        Assert.False(await CalledLatelyAsync(moe));
        (await CallAsync(weekly)).EnsureSuccessStatusCode();
        Assert.True(await CalledLatelyAsync(moe));
        Assert.False(await CalledLatelyAsync(ann));
        await TellOpenWeeksAsync(factory);
        factory.Clock.Now = factory.Clock.Now.AddHours(SocialSession.HoursBetweenCalls).AddMinutes(-1);
        await AssertCallRefusedAsync(await CallAsync(weekly, by: moe.Client), RefusalCode.CalledLately);

        factory.Clock.Now = factory.Clock.Now.AddMinutes(1);
        Assert.False(await CalledLatelyAsync(moe));
        (await CallAsync(weekly, by: moe.Client)).EnsureSuccessStatusCode();
        await factory.DisposeAsync();

        Assert.Equal([WantedTitle(weekly.Date), WantedTitle(weekly.Date)], channel.Deliveries.Select(d => d.Message.Title));
    }

    [Fact]
    public async Task Players_can_be_called_for_only_while_a_week_takes_replies()
    {
        await using var factory = new Factory();
        var weekly = await WeeklyAsync(factory);

        await AssertCallRefusedAsync(await CallAsync(weekly, weekly.Next), RefusalCode.SessionNotOpen);
        await weekly.CancelAsync();
        await AssertCallRefusedAsync(await CallAsync(weekly), RefusalCode.SessionOff);
        await weekly.BringBackAsync();
        Assert.Equal(HttpStatusCode.NotFound, (await CallAsync(weekly, weekly.Date.AddDays(1))).StatusCode);
        factory.Clock.Now = new DateTimeOffset(weekly.Date, new TimeOnly(19, 0), TimeSpan.Zero);
        await AssertCallRefusedAsync(await CallAsync(weekly), RefusalCode.SessionStarted);
    }

    [Fact]
    public async Task A_full_week_calls_for_nobody_until_its_draw_has_an_empty_place_which_the_manager_gives()
    {
        await using var factory = new Factory();
        var weekly = await WeeklyAsync(factory);
        await ChangeSocialAsync(weekly, settings => settings["singles"] = "Allowed");
        var ann = await MemberAsync(factory, weekly.Social.Manager, weekly.Social.ClubId, "Ann");
        var bob = await MemberAsync(factory, weekly.Social.Manager, weekly.Social.ClubId, "Bob");
        var cat = await MemberAsync(factory, weekly.Social.Manager, weekly.Social.ClubId, "Cat");
        var dan = await MemberAsync(factory, weekly.Social.Manager, weekly.Social.ClubId, "Dan");
        var eve = await MemberAsync(factory, weekly.Social.Manager, weekly.Social.ClubId, "Eve");
        foreach (var member in new[] { ann, bob, cat, dan })
        {
            (await member.Client.PutAsJsonAsync($"{weekly.Path}/replies/{member.PlayerId}", new { answer = "In", happyToPlaySingles = true }))
                .EnsureSuccessStatusCode();
        }

        await AssertCallRefusedAsync(await CallAsync(weekly), RefusalCode.WeekFull);
        (await weekly.Social.Manager.PutAsync($"{weekly.Path}/draw", null)).EnsureSuccessStatusCode();
        await AssertCallRefusedAsync(await CallAsync(weekly), RefusalCode.WeekFull);

        // The two left fill the court with singles, but the draw has two empty places.
        (await ReplyAsync(weekly, cat, "Out")).EnsureSuccessStatusCode();
        (await ReplyAsync(weekly, dan, "Out")).EnsureSuccessStatusCode();
        (await CallAsync(weekly)).EnsureSuccessStatusCode();

        // Not on its list, she sees it.
        var told = Assert.Single((await InboxAsync(eve.Client, i => i.Notifications.Count == 1)).Notifications);
        Assert.Equal(WantedTitle(weekly.Date), told.Title);
        Assert.Equal("While there's a draw, you wait until whoever runs it gives you a place.", told.Lines[^1]);
    }

    [Fact]
    public async Task A_call_for_players_is_pushed_naming_nobody_and_giving_no_place_or_time()
    {
        var push = new PushService();
        await using var factory = new Factory { Push = push };
        var weekly = await WeeklyAsync(factory);
        var ann = await MemberAsync(factory, weekly.Social.Manager, weekly.Social.ClubId, "Ann");
        var device = await TurnOnAsync(ann.Client);

        (await CallAsync(weekly)).EnsureSuccessStatusCode();
        await factory.DisposeAsync();

        var sent = Assert.Single(push.Pushes, p => p.Address == device.Address);
        Assert.Equal("A social needs players", device.Read(sent.Body).GetProperty("title").GetString());
    }
}
