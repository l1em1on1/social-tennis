using System.Net;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using Microsoft.Extensions.DependencyInjection;
using SocialTennis.Api.Features.Clubs.Contracts;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>A Social's week at a new time, by a change to it alone or to the Social: who hears, and what stays in the app.</summary>
public partial class NotificationsTests
{
    private static string MovedTitle(DateOnly date, string times) =>
        $"Secret Social has a new time: {When(date.Month, date.Day)}, {times}";

    /// <summary>Changes one week alone, on the Social's own court.</summary>
    private static async Task MoveWeekAsync(
        Weekly weekly, string startTime, string endTime, DateOnly? date = null, string? note = null, HttpClient? by = null)
    {
        var courts = (await weekly.Social.Manager.GetFromJsonAsync<GetClubCourtsResponse>($"/clubs/{weekly.Social.ClubId}/courts"))!.Courts;
        var changed = await (by ?? weekly.Social.Manager).PutAsJsonAsync(
            weekly.PathOf(date ?? weekly.Date),
            new { startTime, endTime, courtIds = new[] { courts.Single().Id }, format = "FullRedraw", singles = "None", note });
        Assert.Equal(HttpStatusCode.NoContent, changed.StatusCode);
    }

    /// <summary>Changes the Social's usual times, and leaves its other settings as they are.</summary>
    private static Task MoveSocialAsync(Weekly weekly, string startTime, string endTime) =>
        ChangeSocialAsync(weekly, settings => (settings["startTime"], settings["endTime"]) = (startTime, endTime));

    /// <summary>Changes some of the Social's settings, and leaves the others as they are.</summary>
    private static async Task ChangeSocialAsync(Weekly weekly, Action<JsonObject> change)
    {
        var path = $"/socials/{weekly.Social.SocialId}";
        var settings = (await weekly.Social.Manager.GetFromJsonAsync<JsonObject>(path))!;
        settings["courtIds"] ??= new JsonArray([.. settings["courts"]!.AsArray().Select(c => c!["id"]!.DeepClone())]);
        change(settings);
        Assert.Equal(HttpStatusCode.NoContent, (await weekly.Social.Manager.PutAsJsonAsync(path, settings)).StatusCode);
    }

    [Fact]
    public async Task A_week_at_a_new_time_tells_everyone_on_its_list_once_but_whoever_moved_it_and_nothing_else_does()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel);
        // Four guests have its places, so Ann, Cat and Dan wait.
        var weekly = await WeeklyAsync(factory);
        foreach (var number in Enumerable.Range(1, 4))
        {
            var guest = await weekly.Social.Manager.PostAsJsonAsync($"{weekly.Path}/list/guests", new { name = $"Guest {number}" });
            Assert.Equal(HttpStatusCode.Created, guest.StatusCode);
        }

        var (social, clubId) = (weekly.Social, weekly.Social.ClubId);
        var ann = await MemberAsync(factory, social.Manager, clubId, "Ann");
        var bob = await MemberAsync(factory, social.Manager, clubId, "Bob");
        var cat = await MemberAsync(factory, social.Manager, clubId, "Cat");
        var dan = await MemberAsync(factory, social.Manager, clubId, "Dan", holder: cat);
        var eve = await MemberAsync(factory, social.Manager, clubId, "Eve");
        var moe = await MemberAsync(factory, social.Manager, clubId, "Moe");
        await factory.MakeManagerAsync(moe.Client, clubId);
        // Never replied, so never told.
        await MemberAsync(factory, social.Manager, clubId, "Fay");
        foreach (var member in (Member[])[ann, cat, dan, moe])
        {
            await weekly.AddAsync(member);
        }

        (await ReplyAsync(weekly, bob, "Maybe")).EnsureSuccessStatusCode();
        (await ReplyAsync(weekly, eve, "Out")).EnsureSuccessStatusCode();

        // A note alone is no news.
        await MoveWeekAsync(weekly, "19:00", "21:00", note: "Bring balls");
        await MoveWeekAsync(weekly, "18:30", "20:30", note: "Bring balls", by: moe.Client);
        // The same again changes nothing.
        await MoveWeekAsync(weekly, "18:30", "20:30");
        await factory.DisposeAsync();

        var (message, told) = Assert.Single(channel.Deliveries);
        Assert.Equal(new[] { ann.UserId, bob.UserId, cat.UserId }.Order(), UsersOf(told).Order());
        Assert.Equal(MovedTitle(weekly.Date, "18:30–20:30"), message.Title);
        Assert.Equal(
            [
                $"Secret Social at {social.ClubName} is now 18:30–20:30 on {When(weekly.Date.Month, weekly.Date.Day)}.",
                "Check you can still play, and change your answer if you can't.",
            ],
            message.Lines);
        Assert.Equal(new NotificationLink("See the week", $"/socials/{social.SocialId}/weeks/{weekly.Date:yyyy-MM-dd}"), message.Link);
    }

    [Fact]
    public async Task New_usual_times_tell_the_list_of_each_week_they_move_and_not_of_one_with_its_own()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel);
        var weekly = await WeeklyAsync(factory);
        var ann = await MemberAsync(factory, weekly.Social.Manager, weekly.Social.ClubId, "Ann");
        var bob = await MemberAsync(factory, weekly.Social.Manager, weekly.Social.ClubId, "Bob");
        await MoveWeekAsync(weekly, "17:00", "19:00");
        await weekly.AddAsync(ann);
        Assert.Equal(HttpStatusCode.NoContent, (await weekly.Social.Manager.PutAsync($"{weekly.PathOf(weekly.Next)}/open", null)).StatusCode);
        await weekly.AddAsync(bob, weekly.Next);

        await MoveSocialAsync(weekly, "18:00", "20:00");
        await factory.DisposeAsync();

        var (message, told) = Assert.Single(channel.Deliveries);
        Assert.Equal(MovedTitle(weekly.Next, "18:00–20:00"), message.Title);
        Assert.Equal([bob.UserId], UsersOf(told));
    }

    [Fact]
    public async Task A_week_moved_while_its_off_tells_nobody_until_its_back_on()
    {
        await using var factory = new Factory();
        var weekly = await WeeklyAsync(factory);
        var ann = await MemberAsync(factory, weekly.Social.Manager, weekly.Social.ClubId, "Ann");
        await weekly.AddAsync(ann);
        await weekly.CancelAsync();
        await InboxAsync(ann.Client, i => i.Notifications is [var only] && only.Title == weekly.OffTitle());

        await MoveWeekAsync(weekly, "18:30", "20:30");
        Assert.Equal(weekly.OffTitle(), Assert.Single((await InboxAsync(ann.Client, _ => true)).Notifications).Title);

        await weekly.BringBackAsync();
        var back = Assert.Single((await InboxAsync(ann.Client, i => i.Notifications is [var only] && only.Title == weekly.BackTitle)).Notifications);
        Assert.Contains("Now it's on again, 18:30–20:30.", back.Lines[0], StringComparison.Ordinal);
    }

    [Fact]
    public async Task A_time_that_changes_again_leaves_no_old_time_for_anyone()
    {
        await using var factory = new Factory();
        var weekly = await WeeklyAsync(factory);
        var ann = await MemberAsync(factory, weekly.Social.Manager, weekly.Social.ClubId, "Ann");
        var moe = await MemberAsync(factory, weekly.Social.Manager, weekly.Social.ClubId, "Moe");
        await factory.MakeManagerAsync(moe.Client, weekly.Social.ClubId);
        await weekly.AddAsync(ann);
        await weekly.AddAsync(moe);
        await MoveWeekAsync(weekly, "18:30", "20:30");
        await InboxAsync(moe.Client, i => i.Notifications is [var only] && only.Title == MovedTitle(weekly.Date, "18:30–20:30"));

        await MoveWeekAsync(weekly, "18:00", "20:00", by: moe.Client);

        // Ann's and Moe's would be kept together, so once she has hers, there's none to come for Moe, who moved it.
        await InboxAsync(ann.Client, i => i.Notifications is [var only] && only.Title == MovedTitle(weekly.Date, "18:00–20:00"));
        Assert.Empty((await InboxAsync(moe.Client, _ => true)).Notifications);
    }

    [Fact]
    public async Task A_week_moved_again_or_off_before_its_news_is_sent_says_nothing()
    {
        await using var factory = new Factory();
        var weekly = await WeeklyAsync(factory);
        var moved = new SocialWeekMoved(weekly.Social.SocialId, weekly.Date, new TimeOnly(18, 30), new TimeOnly(20, 30));

        async Task<bool> SaysAsync()
        {
            await using var scope = factory.Services.CreateAsyncScope();
            var composer = scope.ServiceProvider.GetServices<INotificationComposer>().Single(c => c.Kind == typeof(SocialWeekMoved));
            return await composer.ComposeAsync(moved, CancellationToken.None) is not null;
        }

        await MoveWeekAsync(weekly, "18:30", "20:30");
        Assert.True(await SaysAsync());
        await MoveWeekAsync(weekly, "18:30", "20:00");
        Assert.False(await SaysAsync());
        await MoveWeekAsync(weekly, "18:30", "20:30");
        await weekly.CancelAsync();
        Assert.False(await SaysAsync());
    }

    [Fact]
    public async Task A_new_time_is_pushed_naming_nobody_and_giving_no_place_or_time()
    {
        var push = new PushService();
        await using var factory = new Factory { Push = push };
        var weekly = await WeeklyAsync(factory);
        var ann = await MemberAsync(factory, weekly.Social.Manager, weekly.Social.ClubId, "Ann");
        await weekly.AddAsync(ann);
        var device = await TurnOnAsync(ann.Client);

        await MoveWeekAsync(weekly, "18:30", "20:30");
        await factory.DisposeAsync();

        var sent = Assert.Single(push.Pushes);
        Assert.Equal("A week of your social has a new time", device.Read(sent.Body).GetProperty("title").GetString());
    }
}
