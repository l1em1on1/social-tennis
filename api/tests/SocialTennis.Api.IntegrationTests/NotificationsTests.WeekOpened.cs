using System.Net;
using System.Net.Http.Json;
using SocialTennis.Api.Features.Socials.Contracts;
using SocialTennis.Api.Jobs;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.IntegrationTests;

public partial class NotificationsTests
{
    private static string OpenTitle(DateOnly date) => $"Secret Social is open for replies: {When(date.Month, date.Day)}";

    private static string NewTitle(DateOnly date) => $"New social: Secret Social, from {When(date.Month, date.Day)}";

    private static async Task TellOpenWeeksAsync(Factory factory) =>
        Assert.Equal(JobRunner.Succeeded, await JobRunner.RunAsync(factory.Services, "tell-open-weeks", CancellationToken.None));

    private static void MorningAfter(Factory factory, DateOnly date) =>
        factory.Clock.Now = new DateTimeOffset(date.AddDays(1), new TimeOnly(8, 0), TimeSpan.Zero);

    private static async Task OpenEarlyAsync(Weekly weekly, HttpClient? by = null) =>
        Assert.Equal(
            HttpStatusCode.NoContent,
            (await (by ?? weekly.Social.Manager).PutAsync($"{weekly.PathOf(weekly.Next)}/open", null)).StatusCode);

    private static async Task FollowAsync(Weekly weekly, Member person, bool following = true) =>
        Assert.Equal(
            HttpStatusCode.NoContent,
            (await person.Client.PutAsJsonAsync($"/socials/{weekly.Social.SocialId}/followers/{person.PlayerId}", new { following })).StatusCode);

    [Fact]
    public async Task A_new_Social_is_announced_to_everyone_its_for_and_its_later_weeks_to_followers_once()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel) { Openings = true };
        var weekly = await WeeklyAsync(factory);
        channel.OnlySocialId = weekly.Social.SocialId;
        var (social, clubId) = (weekly.Social, weekly.Social.ClubId);
        var ann = await MemberAsync(factory, social.Manager, clubId, "Ann");
        var bob = await MemberAsync(factory, social.Manager, clubId, "Bob");
        var cat = await MemberAsync(factory, social.Manager, clubId, "Cat");
        var dan = await MemberAsync(factory, social.Manager, clubId, "Dan", holder: cat);
        (await ReplyAsync(weekly, bob, "Out")).EnsureSuccessStatusCode();
        // Cat hears for herself, though Dan's in.
        (await ReplyAsync(weekly, dan, "In")).EnsureSuccessStatusCode();

        // Its first week was open from the start, and saying Out doesn't follow.
        await TellOpenWeeksAsync(factory);
        await channel.WaitForAsync(1);
        // The same morning again, and a morning with the week after still shut, tell nobody.
        await TellOpenWeeksAsync(factory);
        factory.Clock.Now = factory.Clock.Now.AddDays(1);
        await TellOpenWeeksAsync(factory);

        await FollowAsync(weekly, ann);
        MorningAfter(factory, weekly.Date);
        await TellOpenWeeksAsync(factory);
        await channel.WaitForAsync(2);
        await TellOpenWeeksAsync(factory);
        await factory.DisposeAsync();

        Assert.Equal([NewTitle(weekly.Date), OpenTitle(weekly.Next)], channel.Deliveries.Select(d => d.Message.Title));
        var (first, told) = channel.Deliveries.First();
        Assert.Equal(new[] { ann.UserId, cat.UserId }.Order(), UsersOf(told).Order());
        Assert.Equal(
            [$"It's at {social.ClubName}. See the times, and say if you're in.", "Follow it on its page to hear when each new week opens."],
            first.Lines);
        Assert.Equal(new NotificationLink("See the week", $"/socials/{social.SocialId}/weeks/{weekly.Date:yyyy-MM-dd}"), first.Link);
        Assert.Equal(
            new[] { ann.UserId, cat.UserId }.Order(),
            UsersOf(channel.Deliveries.Last().Recipients).Order());
    }

    [Fact]
    public async Task A_week_a_manager_opens_early_is_told_at_once_but_not_to_them_nor_again()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel) { Openings = true };
        var weekly = await WeeklyAsync(factory);
        channel.OnlySocialId = weekly.Social.SocialId;
        var ann = await MemberAsync(factory, weekly.Social.Manager, weekly.Social.ClubId, "Ann");
        var moe = await MemberAsync(factory, weekly.Social.Manager, weekly.Social.ClubId, "Moe");
        await factory.MakeManagerAsync(moe.Client, weekly.Social.ClubId);
        await TellOpenWeeksAsync(factory);
        await channel.WaitForAsync(1);
        await FollowAsync(weekly, ann);
        await FollowAsync(weekly, moe);

        await OpenEarlyAsync(weekly, by: moe.Client);
        await channel.WaitForAsync(2);
        await OpenEarlyAsync(weekly);
        MorningAfter(factory, weekly.Date);
        await TellOpenWeeksAsync(factory);
        await factory.DisposeAsync();

        Assert.Equal(2, channel.Deliveries.Count);
        var (message, told) = channel.Deliveries.Last();
        Assert.Equal(OpenTitle(weekly.Next), message.Title);
        Assert.Equal([ann.UserId], UsersOf(told));
    }

    [Fact]
    public async Task Only_those_the_Social_lets_reply_hear_that_a_week_opened()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel) { Openings = true };
        var weekly = await WeeklyAsync(factory);
        channel.OnlySocialId = weekly.Social.SocialId;
        var (manager, clubId) = (weekly.Social.Manager, weekly.Social.ClubId);
        var ann = await MemberAsync(factory, manager, clubId, "Ann");
        var bob = await MemberAsync(factory, manager, clubId, "Bob");
        await MemberAsync(factory, manager, clubId, "Cat");
        (await manager.PutAsJsonAsync($"/clubs/{clubId}/members/{ann.PlayerId}/level", new { level = 2 })).EnsureSuccessStatusCode();
        (await manager.PutAsJsonAsync($"/clubs/{clubId}/members/{bob.PlayerId}/level", new { level = 5 })).EnsureSuccessStatusCode();
        await ChangeSocialAsync(weekly, settings => (settings["minLevel"], settings["maxLevel"]) = (1, 3));

        await TellOpenWeeksAsync(factory);
        await channel.WaitForAsync(1);
        // Invitation only, its invitations count and its levels don't.
        await ChangeSocialAsync(weekly, settings => settings["invitationOnly"] = true);
        (await manager.PutAsync($"/socials/{weekly.Social.SocialId}/invitations/{bob.PlayerId}", null)).EnsureSuccessStatusCode();
        await channel.WaitForAsync(2);
        await OpenEarlyAsync(weekly);
        await factory.DisposeAsync();

        var titles = new[] { NewTitle(weekly.Date), OpenTitle(weekly.Next) };
        var openings = channel.Deliveries.Where(d => titles.Contains(d.Message.Title)).ToList();
        Assert.Equal([ann.UserId], UsersOf(openings[0].Recipients));
        Assert.Equal([bob.UserId], UsersOf(openings[1].Recipients));
        Assert.Equal(2, openings.Count);
    }

    [Fact]
    public async Task Someone_who_unfollows_hears_of_no_new_week_or_call_and_still_of_a_week_theyre_on()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel) { Openings = true };
        var weekly = await WeeklyAsync(factory);
        channel.OnlySocialId = weekly.Social.SocialId;
        var ann = await MemberAsync(factory, weekly.Social.Manager, weekly.Social.ClubId, "Ann");
        var bob = await MemberAsync(factory, weekly.Social.Manager, weekly.Social.ClubId, "Bob");
        await FollowAsync(weekly, ann, false);
        // Unfollowed first, she isn't told of the new Social either.
        await TellOpenWeeksAsync(factory);
        await channel.WaitForAsync(1);
        Assert.Equal([bob.UserId], UsersOf(channel.Deliveries.Last().Recipients));

        // Bob never followed, and a call may need someone new.
        (await CallAsync(weekly)).EnsureSuccessStatusCode();
        await channel.WaitForAsync(2);
        Assert.Equal([bob.UserId], UsersOf(channel.Deliveries.Last().Recipients));

        // Her In doesn't follow for her, and what happens to her week is still hers to hear.
        (await ReplyAsync(weekly, ann, "In")).EnsureSuccessStatusCode();
        await weekly.CancelAsync();
        await channel.WaitForAsync(3);
        Assert.Equal([ann.UserId], UsersOf(channel.Deliveries.Last().Recipients));

        // With this week off, the next is open: to Bob alone, who follows it.
        await FollowAsync(weekly, bob);
        await TellOpenWeeksAsync(factory);
        await channel.WaitForAsync(4);
        Assert.Equal([bob.UserId], UsersOf(channel.Deliveries.Last().Recipients));
    }

    [Fact]
    public async Task A_new_Social_called_for_first_is_still_announced_as_its_next_week_opens()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel) { Openings = true };
        var weekly = await WeeklyAsync(factory);
        channel.OnlySocialId = weekly.Social.SocialId;
        var ann = await MemberAsync(factory, weekly.Social.Manager, weekly.Social.ClubId, "Ann");
        (await CallAsync(weekly)).EnsureSuccessStatusCode();
        await channel.WaitForAsync(1);

        await OpenEarlyAsync(weekly);
        await channel.WaitForAsync(2);

        Assert.Equal([WantedTitle(weekly.Date), NewTitle(weekly.Next)], channel.Deliveries.Select(d => d.Message.Title));
        Assert.Equal([ann.UserId], UsersOf(channel.Deliveries.Last().Recipients));
    }

    [Fact]
    public async Task An_invitation_only_Social_opened_to_the_Club_is_announced_then()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel) { Openings = true };
        var weekly = await WeeklyAsync(factory);
        await ChangeSocialAsync(weekly, settings => settings["invitationOnly"] = true);
        var ann = await MemberAsync(factory, weekly.Social.Manager, weekly.Social.ClubId, "Ann");
        await TellOpenWeeksAsync(factory);
        channel.OnlySocialId = weekly.Social.SocialId;

        await ChangeSocialAsync(weekly, settings => settings["invitationOnly"] = false);
        await OpenEarlyAsync(weekly);
        await channel.WaitForAsync(1);

        var (message, told) = channel.Deliveries.Last();
        Assert.Equal(NewTitle(weekly.Next), message.Title);
        Assert.Equal([ann.UserId], UsersOf(told));
    }

    [Fact]
    public async Task That_a_week_opened_shows_in_the_app_until_its_day_is_over_and_while_theyd_see_it()
    {
        await using var factory = new Factory { Openings = true };
        var weekly = await WeeklyAsync(factory);
        var ann = await MemberAsync(factory, weekly.Social.Manager, weekly.Social.ClubId, "Ann");
        var bob = await MemberAsync(factory, weekly.Social.Manager, weekly.Social.ClubId, "Bob");
        await weekly.AddAsync(bob, weekly.Date);
        await FollowAsync(weekly, bob);
        await TellOpenWeeksAsync(factory);

        // Not on its list, she still sees it.
        await InboxAsync(ann.Client, i => i.Notifications is [var only] && only.Title == NewTitle(weekly.Date));
        // Out, she can still change her mind.
        (await ReplyAsync(weekly, ann, "Out")).EnsureSuccessStatusCode();
        Assert.Single((await InboxAsync(ann.Client, _ => true)).Notifications);
        // In, it's hers until the day's over, as anyone's.
        (await ReplyAsync(weekly, ann, "In")).EnsureSuccessStatusCode();
        MorningAfter(factory, weekly.Date);
        Assert.Empty((await InboxAsync(ann.Client, _ => true)).Notifications);

        await TellOpenWeeksAsync(factory);
        await InboxAsync(ann.Client, i => i.Notifications is [var only] && only.Title == OpenTitle(weekly.Next));
        await InboxAsync(bob.Client, i => i.Notifications is [var only] && only.Title == OpenTitle(weekly.Next));
        // Only Bob's invited now, so the week's no longer Ann's to see.
        await ChangeSocialAsync(weekly, settings => settings["invitationOnly"] = true);
        (await weekly.Social.Manager.PutAsync($"/socials/{weekly.Social.SocialId}/invitations/{bob.PlayerId}", null)).EnsureSuccessStatusCode();
        Assert.Empty((await InboxAsync(ann.Client, _ => true)).Notifications);
        await InboxAsync(bob.Client, i => i.Notifications.Count == 2);

        await weekly.CancelAsync(weekly.Next);
        await InboxAsync(bob.Client, i => i.Notifications.All(n => n.Title != OpenTitle(weekly.Next)));
    }

    [Fact]
    public async Task New_times_for_an_open_week_leave_its_opening_with_those_who_havent_replied()
    {
        await using var factory = new Factory { Openings = true };
        var weekly = await WeeklyAsync(factory);
        var ann = await MemberAsync(factory, weekly.Social.Manager, weekly.Social.ClubId, "Ann");
        var bob = await MemberAsync(factory, weekly.Social.Manager, weekly.Social.ClubId, "Bob");
        await TellOpenWeeksAsync(factory);
        await InboxAsync(ann.Client, i => i.Notifications is [var only] && only.Title == NewTitle(weekly.Date));
        await InboxAsync(bob.Client, i => i.Notifications is [var only] && only.Title == NewTitle(weekly.Date));
        (await ReplyAsync(weekly, bob, "In")).EnsureSuccessStatusCode();

        await MoveWeekAsync(weekly, "18:30", "20:30");

        // On the list, he hears the new times in its place. Ann isn't, and can still reply.
        await InboxAsync(bob.Client, i => i.Notifications is [var only] && only.Title == MovedTitle(weekly.Date, "18:30–20:30"));
        Assert.Equal(NewTitle(weekly.Date), Assert.Single((await InboxAsync(ann.Client, _ => true)).Notifications).Title);

        await weekly.CancelAsync();
        Assert.Empty((await InboxAsync(ann.Client, _ => true)).Notifications);
    }

    [Fact]
    public async Task A_week_open_for_replies_is_pushed_naming_nobody_and_giving_no_place_or_time()
    {
        var push = new PushService();
        await using var factory = new Factory { Push = push, Openings = true };
        var weekly = await WeeklyAsync(factory);
        var ann = await MemberAsync(factory, weekly.Social.Manager, weekly.Social.ClubId, "Ann");
        var device = await TurnOnAsync(ann.Client);

        await TellOpenWeeksAsync(factory);
        await factory.DisposeAsync();

        var sent = Assert.Single(push.Pushes, p => p.Address == device.Address);
        Assert.Equal("Your club has a new social", device.Read(sent.Body).GetProperty("title").GetString());
    }
}
