using System.Net;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Clubs.Contracts;
using SocialTennis.Api.Features.Notifications.Contracts;
using SocialTennis.Api.Jobs;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>A Social's week left short by someone leaving: which of them tell, who hears, and until when.</summary>
public partial class NotificationsTests
{
    private static string ShortTitle(DrawnWeek week) =>
        $"Secret Social is short of players: {When(week.Weekly.Date.Month, week.Weekly.Date.Day)}";

    /// <summary>Whether the User has the week's gap in the app.</summary>
    private static bool Short(GetNotificationsResponse inbox, DrawnWeek week) => inbox.Notifications.Any(n => n.Title == ShortTitle(week));

    /// <summary>The Social's own manager, whom the Admin's Club manager gave it: a Social manager who runs nothing else.</summary>
    private static async Task<Member> RunnerAsync(Factory factory, DrawnWeek week, string name, bool given = true)
    {
        var social = week.Weekly.Social;
        var member = await MemberAsync(factory, week.Manager, social.ClubId, name);
        (await week.Manager.PutAsync($"/clubs/{social.ClubId}/social-managers/{member.UserId}", null)).EnsureSuccessStatusCode();
        if (given)
        {
            (await week.Manager.PutAsync($"/socials/{social.SocialId}/managers/{member.UserId}", null)).EnsureSuccessStatusCode();
        }

        return member;
    }

    [Fact]
    public async Task Before_the_draw_a_court_the_list_no_longer_fills_tells_those_who_run_the_social_and_a_smaller_loss_tells_nobody()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel);
        var week = await DrawnWeekAsync(factory, guests: 3);
        var ann = await ListedAsync(factory, week, "Ann");
        var bob = await ListedAsync(factory, week, "Bob");
        var sam = await RunnerAsync(factory, week, "Sam");
        await RunnerAsync(factory, week, "Another social's", given: false);
        var managerId = await UserIdAsync(week.Manager);

        // Five in on one court, then four: it's still full.
        (await ReplyAsync(week.Weekly, bob, "Out")).EnsureSuccessStatusCode();
        // Then three, which fill none.
        (await ReplyAsync(week.Weekly, ann, "Maybe")).EnsureSuccessStatusCode();
        await channel.WaitForAsync(1);
        // And two: it was short already.
        await week.TakeOffAsync(week.Guests[0]);
        await factory.DisposeAsync();

        var (message, told) = Assert.Single(channel.Deliveries);
        Assert.Equal(new[] { managerId, sam.UserId }.Order(), UsersOf(told).Order());
        Assert.Equal(ShortTitle(week), message.Title);
        Assert.StartsWith($"Someone's off the list at {week.Weekly.Social.ClubName}.", Assert.Single(message.Lines), StringComparison.Ordinal);
        Assert.Equal(
            new NotificationLink("See the week", $"/socials/{week.Weekly.Social.SocialId}/weeks/{week.Weekly.Date:yyyy-MM-dd}"), message.Link);
    }

    [Fact]
    public async Task After_the_draw_every_empty_place_tells_and_says_whether_anyone_waits_but_not_whoever_left_it()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel);
        var week = await DrawnWeekAsync(factory, guests: 2);
        var sam = await RunnerAsync(factory, week, "Sam");
        var managerId = await UserIdAsync(week.Manager);
        await week.Weekly.AddAsync(sam);
        var ann = await ListedAsync(factory, week, "Ann");
        var bob = await ListedAsync(factory, week, "Bob");
        await week.DrawAsync();
        await channel.WaitForAsync(2);

        // One waiting has no place to leave.
        (await ReplyAsync(week.Weekly, bob, "Out")).EnsureSuccessStatusCode();
        (await ReplyAsync(week.Weekly, ann, "Out")).EnsureSuccessStatusCode();
        await channel.WaitForAsync(3);
        await week.Weekly.AddAsync(bob);
        (await ReplyAsync(week.Weekly, sam, "Out")).EnsureSuccessStatusCode();
        await factory.DisposeAsync();

        var gaps = channel.Deliveries.Where(d => d.Message.Title == ShortTitle(week)).ToList();
        Assert.Equal(2, gaps.Count);
        var club = week.Weekly.Social.ClubName;
        Assert.Equal(new[] { managerId, sam.UserId }.Order(), UsersOf(gaps[0].Recipients).Order());
        Assert.Equal([$"There's an empty place in the draw at {club}.", "Nobody's waiting, so you'll need to find someone."], gaps[0].Message.Lines);
        Assert.Equal([managerId], UsersOf(gaps[1].Recipients));
        Assert.Equal([$"There are 2 empty places in the draw at {club}.", "Someone's waiting, so you can give it to them."], gaps[1].Message.Lines);
    }

    [Fact]
    public async Task A_gap_leaves_the_bell_once_its_filled_and_when_the_draw_changes()
    {
        await using var factory = new Factory();
        var week = await DrawnWeekAsync(factory, guests: 3);
        var ann = await ListedAsync(factory, week, "Ann");
        var manager = week.Manager;

        (await ReplyAsync(week.Weekly, ann, "Out")).EnsureSuccessStatusCode();
        await InboxAsync(manager, i => Short(i, week));
        (await ReplyAsync(week.Weekly, ann, "In")).EnsureSuccessStatusCode();
        Assert.False(Short(await InboxAsync(manager, _ => true), week));

        await week.DrawAsync();
        await ListedAsync(factory, week, "Bob");
        (await ReplyAsync(week.Weekly, ann, "Out")).EnsureSuccessStatusCode();
        await InboxAsync(manager, i => Short(i, week));
        // Off, it can't be filled; back on, it's as short as it was.
        await week.Weekly.CancelAsync();
        Assert.False(Short(await InboxAsync(manager, _ => true), week));
        await week.Weekly.BringBackAsync();
        Assert.True(Short(await InboxAsync(manager, _ => true), week));

        await week.GiveAsync(await week.PlaceOfAsync(null), "Bob");
        Assert.False(Short(await InboxAsync(manager, _ => true), week));
    }

    [Fact]
    public async Task A_gap_is_shown_only_while_they_run_the_social()
    {
        await using var factory = new Factory();
        var week = await DrawnWeekAsync(factory, guests: 3);
        var sam = await RunnerAsync(factory, week, "Sam");
        var ann = await ListedAsync(factory, week, "Ann");
        // Sam's on the list too, and hears of the week as anyone on it does: the gap is kept apart.
        (await ReplyAsync(week.Weekly, sam, "Maybe")).EnsureSuccessStatusCode();
        (await ReplyAsync(week.Weekly, ann, "Out")).EnsureSuccessStatusCode();
        await InboxAsync(sam.Client, i => Short(i, week));
        await MoveWeekAsync(week.Weekly, "18:30", "20:30");
        await InboxAsync(sam.Client, i => i.Notifications.Count == 2 && Short(i, week));

        (await week.Manager.DeleteAsync($"/socials/{week.Weekly.Social.SocialId}/managers/{sam.UserId}")).EnsureSuccessStatusCode();
        Assert.False(Short(await InboxAsync(sam.Client, _ => true), week));
    }

    [Fact]
    public async Task A_social_manager_has_the_managers_switch_and_off_it_hears_of_no_gap()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel);
        var week = await DrawnWeekAsync(factory, guests: 3);
        var sam = await RunnerAsync(factory, week, "Sam");
        var ann = await ListedAsync(factory, week, "Ann");
        Assert.Null((await PreferenceAsync(ann)).Managing);
        Assert.True((await PreferenceAsync(sam)) is { Managing: true, ManagingPushed: true });
        (await sam.Client.PutAsJsonAsync("/notifications/preference/groups/Managing", new { on = false })).EnsureSuccessStatusCode();
        var managerId = await UserIdAsync(week.Manager);

        (await ReplyAsync(week.Weekly, ann, "Out")).EnsureSuccessStatusCode();
        await factory.DisposeAsync();

        Assert.Equal([managerId], UsersOf(Assert.Single(channel.Deliveries).Recipients));

        static async Task<GetNotificationPreferenceResponse> PreferenceAsync(Member member) =>
            (await member.Client.GetFromJsonAsync<GetNotificationPreferenceResponse>("/notifications/preference"))!;
    }

    [Fact]
    public async Task Someone_off_the_invitations_who_leaves_a_gap_tells_whoever_else_runs_it()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel);
        var social = await InvitationOnlySocialAsync(factory);
        var weeks = await social.Manager.GetFromJsonAsync<Features.Socials.Contracts.GetSocialSessionsResponse>($"/socials/{social.SocialId}/sessions");
        var week = new DrawnWeek(new Weekly(social, weeks!.Sessions[0].Date, weeks.Sessions[1].Date), []);
        var sam = await RunnerAsync(factory, week, "Sam");
        foreach (var number in Enumerable.Range(1, 3))
        {
            (await social.Manager.PostAsJsonAsync($"{week.Weekly.Path}/list/guests", new { name = $"Guest {number}" })).EnsureSuccessStatusCode();
        }

        var ann = await ListedAsync(factory, week, "Ann");
        (await social.Manager.DeleteAsync($"/socials/{social.SocialId}/invitations/{ann.PlayerId}")).EnsureSuccessStatusCode();
        await factory.DisposeAsync();

        var gap = Assert.Single(channel.Deliveries, d => d.Message.Title == ShortTitle(week));
        Assert.Equal([sam.UserId], UsersOf(gap.Recipients));
    }

    [Fact]
    public async Task Taking_someone_off_or_turning_the_social_invitation_only_tells_whoever_else_runs_it()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel);
        var week = await DrawnWeekAsync(factory, guests: 3);
        var sam = await RunnerAsync(factory, week, "Sam");
        await ListedAsync(factory, week, "Ann");

        await week.TakeOffAsync("Ann");
        await channel.WaitForAsync(2);
        await ListedAsync(factory, week, "Bob");
        await SetSocialAsync(week, settings => settings["invitationOnly"] = true);
        await factory.DisposeAsync();

        var gaps = channel.Deliveries.Where(d => d.Message.Title == ShortTitle(week)).ToList();
        Assert.Equal(2, gaps.Count);
        Assert.All(gaps, d => Assert.Equal([sam.UserId], UsersOf(d.Recipients)));
    }

    /// <summary>Adds the Club's second court: both.</summary>
    private static async Task<List<Guid>> TwoCourtsAsync(DrawnWeek week)
    {
        var path = $"/clubs/{week.Weekly.Social.ClubId}/courts";
        (await week.Manager.PostAsJsonAsync(path, new { number = 2, surface = "Astro", lights = false })).EnsureSuccessStatusCode();
        return [.. (await week.Manager.GetFromJsonAsync<GetClubCourtsResponse>(path))!.Courts.Select(c => c.Id)];
    }

    /// <summary>Saves the Social's settings as they are, but for this change.</summary>
    private static async Task SetSocialAsync(DrawnWeek week, Action<JsonObject> change)
    {
        var path = $"/socials/{week.Weekly.Social.SocialId}";
        var settings = (await week.Manager.GetFromJsonAsync<JsonObject>(path))!;
        settings["courtIds"] ??= new JsonArray([.. settings["courts"]!.AsArray().Select(c => c!["id"]!.DeepClone())]);
        change(settings);
        Assert.Equal(HttpStatusCode.NoContent, (await week.Manager.PutAsJsonAsync(path, settings)).StatusCode);
    }

    private static async Task HappyAsync(DrawnWeek week, Member member) =>
        (await member.Client.PutAsJsonAsync($"{week.Weekly.Path}/replies/{member.PlayerId}", new { answer = "In", happyToPlaySingles = true }))
            .EnsureSuccessStatusCode();

    private static async Task OnCourtsAsync(DrawnWeek week, IEnumerable<Guid> courtIds, string singles) =>
        (await week.Manager.PutAsJsonAsync(
            week.Weekly.Path, new { startTime = "19:00", endTime = "21:00", courtIds, format = "FullRedraw", singles })).EnsureSuccessStatusCode();

    [Fact]
    public async Task A_week_that_loses_a_second_court_is_short_until_both_are_filled_or_given_up()
    {
        await using var factory = new Factory();
        var week = await DrawnWeekAsync(factory, guests: 8);
        var courts = await TwoCourtsAsync(week);
        await OnCourtsAsync(week, courts, "None");
        // Who hears, as the manager makes each change.
        var sam = await RunnerAsync(factory, week, "Sam");

        // Seven in is one court short; three, one at a time, is two.
        await week.TakeOffAsync(week.Guests[0]);
        await InboxAsync(sam.Client, i => Short(i, week));
        foreach (var guest in week.Guests.Skip(1).Take(4))
        {
            await week.TakeOffAsync(guest);
        }

        const string five = "5 more players would fill the courts again.";
        var inbox = await InboxAsync(sam.Client, i => i.Notifications.Any(n => n.Title == ShortTitle(week) && n.Lines[0].EndsWith(five, StringComparison.Ordinal)));
        Assert.Single(inbox.Notifications, n => n.Title == ShortTitle(week));

        // One court full again, and the other still isn't.
        await ListedAsync(factory, week, "Ann");
        Assert.True(Short(await InboxAsync(sam.Client, _ => true), week));

        // The manager gives that one up.
        await OnCourtsAsync(week, courts.Take(1), "None");
        Assert.False(Short(await InboxAsync(sam.Client, _ => true), week));
    }

    [Fact]
    public async Task A_singles_court_is_short_until_someone_happy_to_play_singles_joins()
    {
        await using var factory = new Factory();
        var week = await DrawnWeekAsync(factory, guests: 4);
        await OnCourtsAsync(week, await TwoCourtsAsync(week), "Allowed");
        var ann = await MemberAsync(factory, week.Manager, week.Weekly.Social.ClubId, "Ann");
        var bob = await MemberAsync(factory, week.Manager, week.Weekly.Social.ClubId, "Bob");
        await HappyAsync(week, ann);
        await HappyAsync(week, bob);

        (await ReplyAsync(week.Weekly, bob, "Out")).EnsureSuccessStatusCode();
        await InboxAsync(week.Manager, i => Short(i, week));
        var gap = new SocialGap(week.Weekly.Social.SocialId, week.Weekly.Date, CourtsToFill: 2);
        Assert.Equal(
            [$"Someone's off the list at {week.Weekly.Social.ClubName}. One more player, happy to play singles, would fill the court again."],
            (await SaidAsync(factory, gap))!.Lines);
        // As many as before, but one of the two over doesn't play singles.
        (await ReplyAsync(week.Weekly, bob, "In")).EnsureSuccessStatusCode();
        Assert.True(Short(await InboxAsync(week.Manager, _ => true), week));

        await HappyAsync(week, bob);
        Assert.False(Short(await InboxAsync(week.Manager, _ => true), week));
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task A_gap_counted_with_singles_goes_when_the_week_or_the_social_changes_them(bool social)
    {
        await using var factory = new Factory();
        var week = await DrawnWeekAsync(factory, guests: 4);
        var courts = await TwoCourtsAsync(week);
        Task SetAsync(string singles) => social
            ? SetSocialAsync(week, settings => (settings["courtIds"], settings["singles"]) = (new JsonArray([.. courts.Select(c => JsonValue.Create(c))]), singles))
            : OnCourtsAsync(week, courts, singles);
        await SetAsync("Allowed");
        var ann = await MemberAsync(factory, week.Manager, week.Weekly.Social.ClubId, "Ann");
        var bob = await MemberAsync(factory, week.Manager, week.Weekly.Social.ClubId, "Bob");
        await HappyAsync(week, ann);
        await HappyAsync(week, bob);
        (await ReplyAsync(week.Weekly, bob, "Out")).EnsureSuccessStatusCode();
        await InboxAsync(week.Manager, i => Short(i, week));

        // With no singles, the four guests' court is the only one the six ever filled.
        await SetAsync("None");
        Assert.False(Short(await InboxAsync(week.Manager, _ => true), week));
    }

    [Fact]
    public async Task A_gap_never_filled_leaves_the_bell_once_the_weeks_date_is_over_in_the_Club()
    {
        await using var factory = new Factory();
        var week = await DrawnWeekAsync(factory, guests: 3);
        var ann = await ListedAsync(factory, week, "Ann");
        (await ReplyAsync(week.Weekly, ann, "Out")).EnsureSuccessStatusCode();
        await InboxAsync(week.Manager, i => Short(i, week));

        // In summer London's midnight is 23:00 UTC, so a minute before it is still the week's date.
        StartWeek(factory, week.Weekly);
        var midnight = factory.Clock.Now.AddHours(4.5);
        factory.Clock.Now = midnight.AddMinutes(-1);
        Assert.True(Short(await InboxAsync(week.Manager, _ => true), week));
        factory.Clock.Now = midnight;
        Assert.False(Short(await InboxAsync(week.Manager, _ => true), week));
    }

    [Fact]
    public async Task An_account_deleted_leaves_a_gap_whether_an_Admin_deletes_it_or_the_retention_job()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel);
        var week = await DrawnWeekAsync(factory, guests: 2);
        var ann = await ListedAsync(factory, week, "Ann");
        var bob = await ListedAsync(factory, week, "Bob");
        await week.DrawAsync();
        await channel.WaitForAsync(2);
        var managerId = await UserIdAsync(week.Manager);

        (await (await factory.AdminClientAsync()).DeleteAsync($"/users/{ann.UserId}")).EnsureSuccessStatusCode();
        await channel.WaitForAsync(3);
        await using (var scope = factory.Services.CreateAsyncScope())
        {
            var longAgo = factory.Clock.Now.AddMonths(-PurgeInactiveAccountsJob.Months - 1);
            await scope.ServiceProvider.GetRequiredService<TennisDbContext>().Users
                .Where(u => u.Id == bob.UserId)
                .ExecuteUpdateAsync(set => set.SetProperty(u => u.LastSignedInAt, longAgo));
        }

        Assert.Equal(JobRunner.Succeeded, await JobRunner.RunAsync(factory.Services, "purge-inactive-accounts", CancellationToken.None));
        await factory.DisposeAsync();

        var gaps = channel.Deliveries.Where(d => d.Message.Title == ShortTitle(week)).ToList();
        Assert.Equal(["There's an empty place", "There are 2 empty places"], gaps.Select(d => d.Message.Lines[0].Split(" in the draw")[0]));
        Assert.All(gaps, d => Assert.Equal([managerId], UsersOf(d.Recipients)));
    }

    [Fact]
    public async Task What_a_job_raised_is_delivered_as_its_queue_stops_though_it_never_started()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel);
        var game = await GameAsync(factory);
        var raised = await ThreeForAsync(factory, game);
        using var queue = QueueOf(factory);
        foreach (var notification in raised)
        {
            queue.Enqueue(notification);
        }

        await queue.StopAsync(CancellationToken.None);

        Assert.Equal(raised.Length, channel.Deliveries.Count);
    }

    [Fact]
    public async Task A_gap_is_pushed_naming_nobody_and_no_social_and_nothing_is_said_once_its_filled()
    {
        var push = new PushService();
        await using var factory = new Factory { Push = push };
        var week = await DrawnWeekAsync(factory, guests: 3);
        var ann = await ListedAsync(factory, week, "Ann");
        var device = await TurnOnAsync(week.Manager);
        var (socialId, date) = (week.Weekly.Social.SocialId, week.Weekly.Date);

        (await ReplyAsync(week.Weekly, ann, "Out")).EnsureSuccessStatusCode();
        await UntilAsync(() => Task.FromResult(push.Pushes.Count == 1));

        Assert.Equal("A social you run is short of players", device.Read(Assert.Single(push.Pushes).Body).GetProperty("title").GetString());
        var gap = new SocialGap(socialId, date, CourtsToFill: 1);
        Assert.Equal(
            [$"Someone's off the list at {week.Weekly.Social.ClubName}. One more player would fill the court again."], (await SaidAsync(factory, gap))!.Lines);
        (await ReplyAsync(week.Weekly, ann, "In")).EnsureSuccessStatusCode();
        Assert.Null(await SaidAsync(factory, gap));
        Assert.Null(await SaidAsync(factory, gap with { CourtsToFill = null }));
        Assert.Equal(HttpStatusCode.NoContent, (await ReplyAsync(week.Weekly, ann, "Out")).StatusCode);
        (await week.Manager.PostAsync($"/socials/{socialId}/end", null)).EnsureSuccessStatusCode();
        Assert.Null(await SaidAsync(factory, gap));
    }
}
