using System.Net;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using Microsoft.Extensions.DependencyInjection;
using SocialTennis.Api.Features.Notifications.Contracts;
using SocialTennis.Api.Features.Socials.Contracts;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.IntegrationTests;

public partial class NotificationsTests
{
    /// <summary>On one court, so its draw has four places.</summary>
    private sealed record DrawnWeek(Weekly Weekly, IReadOnlyList<Guid> Guests)
    {
        public HttpClient Manager => Weekly.Social.Manager;

        public string PlayingTitle => $"You're playing at Secret Social: {Day}";

        public string WaitingTitle => $"You're back on the waiting list for Secret Social: {Day}";

        public string TakenOffTitle => $"You're off the list for Secret Social: {Day}";

        private string Day => When(Weekly.Date.Month, Weekly.Date.Day);

        public async Task DrawAsync(HttpClient? by = null) => Changed(await (by ?? Manager).PutAsync($"{Weekly.Path}/draw", null));

        public async Task TakeOffAsync(Guid entryId) => Changed(await Manager.DeleteAsync($"{Weekly.Path}/list/{entryId}"));

        public async Task TakeOffAsync(string name) => await TakeOffAsync(await EntryAsync(name));

        public async Task OrderAsync(params Guid[] order) => Changed(await Manager.PutAsJsonAsync($"{Weekly.Path}/list", new { order }));

        public async Task GiveAsync(int place, string name) =>
            Changed(await Manager.PutAsJsonAsync($"{Weekly.Path}/draw/places/{place}", new { entryId = await EntryAsync(name) }));

        public async Task<int> PlaceOfAsync(Guid? entryId)
        {
            var draw = (await Manager.GetFromJsonAsync<GetSocialSessionResponse>(Weekly.Path))!.Draw!;
            return draw.Places.First(p => p.EntryId == entryId).Place;
        }

        public async Task<Guid> EntryAsync(string name) => (await ListAsync()).Single(e => e.Name == name).Id;

        private async Task<List<SocialListEntry>> ListAsync()
        {
            var list = (await Manager.GetFromJsonAsync<GetSocialSessionResponse>(Weekly.Path))!.List;
            return [.. list.Playing, .. list.Waiting, .. list.Maybes];
        }

        private static void Changed(HttpResponseMessage response) => Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
    }

    private static async Task<DrawnWeek> DrawnWeekAsync(Factory factory, int guests)
    {
        var weekly = await WeeklyAsync(factory);
        var ids = new List<Guid>();
        foreach (var number in Enumerable.Range(1, guests))
        {
            var added = await weekly.Social.Manager.PostAsJsonAsync($"{weekly.Path}/list/guests", new { name = $"Guest {number}" });
            Assert.Equal(HttpStatusCode.Created, added.StatusCode);
            ids.Add((await added.Content.ReadFromJsonAsync<AddGuestToSocialListResponse>())!.Id);
        }

        return new DrawnWeek(weekly, ids);
    }

    private static async Task<Member> ListedAsync(Factory factory, DrawnWeek week, string name, Member? holder = null)
    {
        var member = await MemberAsync(factory, week.Manager, week.Weekly.Social.ClubId, name, holder);
        await week.Weekly.AddAsync(member);
        return member;
    }

    private static async Task<NotificationMessage?> SaidAsync(Factory factory, Notification queued)
    {
        await using var scope = factory.Services.CreateAsyncScope();
        var composer = scope.ServiceProvider.GetServices<INotificationComposer>().Single(c => c.Kind == queued.GetType());
        return await composer.ComposeAsync(queued, CancellationToken.None);
    }

    private static async Task KeepsAsync(Member member, string title) =>
        await InboxAsync(member.Client, i => i.Notifications is [var only] && only.Title == title);

    private static async Task KeepsNoneAsync(Member member) => Assert.Empty((await InboxAsync(member.Client, _ => true)).Notifications);

    [Fact]
    public async Task The_draw_tells_everyone_with_a_place_a_User_once_for_all_theirs_and_nobody_waiting()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel);
        var week = await DrawnWeekAsync(factory, guests: 1);
        var social = week.Weekly.Social;
        var ann = await ListedAsync(factory, week, "Ann");
        var dan = await ListedAsync(factory, week, "Dan");
        await ListedAsync(factory, week, "Cat", holder: dan);
        var eve = await ListedAsync(factory, week, "Eve");
        // Up and down the list before there's a draw is no news.
        var (guest, anns, dans, cats, eves) = (
            week.Guests[0], await week.EntryAsync("Ann"), await week.EntryAsync("Dan"), await week.EntryAsync("Cat"), await week.EntryAsync("Eve"));
        await week.OrderAsync(eves, guest, anns, dans, cats);
        await week.OrderAsync(guest, anns, dans, cats, eves);

        await week.DrawAsync();
        await channel.WaitForAsync(2);
        // The same draw again gives nobody a place they hadn't.
        await week.DrawAsync();
        await factory.DisposeAsync();

        Assert.Equal(2, channel.Deliveries.Count);
        Assert.DoesNotContain(channel.Deliveries, d => UsersOf(d.Recipients).Contains(eve.UserId));
        var message = channel.Deliveries.Single(d => UsersOf(d.Recipients).SequenceEqual([ann.UserId])).Message;
        Assert.Equal(week.PlayingTitle, message.Title);
        Assert.Equal(
            [$"Ann is in the draw at {social.ClubName}, 19:00–21:00.", "Can't make it now? Say you're out, so someone else can play."],
            message.Lines);
        Assert.Equal(new NotificationLink("See the week", $"/socials/{social.SocialId}/weeks/{week.Weekly.Date:yyyy-MM-dd}"), message.Link);
        var both = channel.Deliveries.Single(d => UsersOf(d.Recipients).SequenceEqual([dan.UserId])).Message;
        Assert.Equal($"Cat and Dan are in the draw at {social.ClubName}, 19:00–21:00.", both.Lines[0]);
    }

    [Fact]
    public async Task A_change_to_the_draw_tells_only_who_comes_in_and_who_waits_again()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel);
        var week = await DrawnWeekAsync(factory, guests: 3);
        var ann = await ListedAsync(factory, week, "Ann");
        var bob = await ListedAsync(factory, week, "Bob");
        var (anns, bobs) = (await week.EntryAsync("Ann"), await week.EntryAsync("Bob"));
        await week.DrawAsync();
        await channel.WaitForAsync(1);

        // By the list's order, then by hand.
        await week.OrderAsync([.. week.Guests, bobs, anns]);
        await channel.WaitForAsync(3);
        await week.GiveAsync(await week.PlaceOfAsync(bobs), "Ann");
        await channel.WaitForAsync(5);
        await factory.DisposeAsync();

        Assert.Equal(
            [
                (ann.UserId, week.PlayingTitle),
                (ann.UserId, week.WaitingTitle),
                (bob.UserId, week.PlayingTitle),
                (bob.UserId, week.WaitingTitle),
                (ann.UserId, week.PlayingTitle),
            ],
            channel.Deliveries.Select(d => (Assert.Single(UsersOf(d.Recipients)), d.Message.Title)));
        Assert.Equal(
            [
                $"The draw at {week.Weekly.Social.ClubName} has changed, and Ann is waiting for a place again.",
                "Sorry about that! We'll tell you if you get one.",
            ],
            channel.Deliveries.ElementAt(1).Message.Lines);
    }

    [Fact]
    public async Task A_draw_made_again_tells_only_those_who_werent_in_the_last_one()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel);
        var week = await DrawnWeekAsync(factory, guests: 3);
        var ann = await ListedAsync(factory, week, "Ann");
        var bob = await ListedAsync(factory, week, "Bob");
        await week.DrawAsync();
        await channel.WaitForAsync(1);
        await week.TakeOffAsync(week.Guests[0]);

        await week.DrawAsync();
        await factory.DisposeAsync();

        Assert.Equal(
            [(ann.UserId, week.PlayingTitle), (bob.UserId, week.PlayingTitle)],
            channel.Deliveries.Select(d => (Assert.Single(UsersOf(d.Recipients)), d.Message.Title)));
    }

    [Fact]
    public async Task An_empty_place_filled_on_the_night_tells_whoever_gets_it_without_asking_for_a_reply()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel);
        var week = await DrawnWeekAsync(factory, guests: 4);
        var ann = await ListedAsync(factory, week, "Ann");
        await week.DrawAsync();
        StartWeek(factory, week.Weekly);

        // Someone leaving fills nothing by itself.
        await week.TakeOffAsync(week.Guests[0]);
        await week.GiveAsync(await week.PlaceOfAsync(null), "Ann");
        await factory.DisposeAsync();

        var (message, told) = Assert.Single(channel.Deliveries);
        Assert.Equal([ann.UserId], UsersOf(told));
        Assert.Equal(week.PlayingTitle, message.Title);
        Assert.Single(message.Lines);
    }

    [Fact]
    public async Task A_place_with_every_round_scored_tells_nobody()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel);
        var week = await DrawnWeekAsync(factory, guests: 4);
        var path = $"/socials/{week.Weekly.Social.SocialId}";
        var settings = (await week.Manager.GetFromJsonAsync<JsonObject>(path))!;
        settings["courtIds"] ??= new JsonArray([.. settings["courts"]!.AsArray().Select(c => c!["id"]!.DeepClone())]);
        settings["keepScores"] = true;
        Assert.Equal(HttpStatusCode.NoContent, (await week.Manager.PutAsJsonAsync(path, settings)).StatusCode);
        await ListedAsync(factory, week, "Ann");
        await week.DrawAsync();
        StartWeek(factory, week.Weekly);
        var draw = (await week.Manager.GetFromJsonAsync<GetSocialSessionResponse>(week.Weekly.Path))!.Draw!;
        foreach (var game in draw.Rounds.SelectMany(r => r.Games))
        {
            (await week.Manager.PutAsJsonAsync($"{week.Weekly.Path}/games/{game.Id}/score", new { side1 = 6, side2 = 4 })).EnsureSuccessStatusCode();
        }

        await week.GiveAsync(1, "Ann");
        await factory.DisposeAsync();

        Assert.Empty(channel.Deliveries);
    }

    [Fact]
    public async Task Whoever_a_manager_takes_off_the_list_is_told_before_the_draw_and_after()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel);
        var week = await DrawnWeekAsync(factory, guests: 3);
        var ann = await ListedAsync(factory, week, "Ann");
        var bob = await ListedAsync(factory, week, "Bob");
        var cat = await MemberAsync(factory, week.Manager, week.Weekly.Social.ClubId, "Cat");
        (await ReplyAsync(week.Weekly, cat, "Maybe")).EnsureSuccessStatusCode();

        await week.TakeOffAsync("Cat");
        await channel.WaitForAsync(1);
        await week.DrawAsync();
        await channel.WaitForAsync(2);
        // Ann's place stays empty, so Bob hears nothing.
        await week.TakeOffAsync("Ann");
        await channel.WaitForAsync(3);
        await week.TakeOffAsync("Bob");
        // A guest has nobody to tell.
        await week.TakeOffAsync(week.Guests[0]);
        await factory.DisposeAsync();

        Assert.Equal(
            [
                (cat.UserId, week.TakenOffTitle),
                (ann.UserId, week.PlayingTitle),
                (ann.UserId, week.TakenOffTitle),
                (bob.UserId, week.TakenOffTitle),
            ],
            channel.Deliveries.Select(d => (Assert.Single(UsersOf(d.Recipients)), d.Message.Title)));
        Assert.Equal(
            [$"A manager took Cat off the list at {week.Weekly.Social.ClubName}.", "Not sure why? Have a word with whoever runs it."],
            channel.Deliveries.First().Message.Lines);
    }

    [Fact]
    public async Task Whoever_makes_the_change_isnt_told()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel);
        var week = await DrawnWeekAsync(factory, guests: 3);
        var ann = await ListedAsync(factory, week, "Ann");
        await factory.MakeManagerAsync(ann.Client, week.Weekly.Social.ClubId);

        await week.DrawAsync(by: ann.Client);
        (await ann.Client.DeleteAsync($"{week.Weekly.Path}/list/{await week.EntryAsync("Ann")}")).EnsureSuccessStatusCode();
        await factory.DisposeAsync();

        // Whoever else runs it hears of the place it left empty.
        Assert.DoesNotContain(channel.Deliveries, d => UsersOf(d.Recipients).Contains(ann.UserId));
    }

    [Fact]
    public async Task A_manager_who_asked_to_hears_of_their_place_in_the_draw_they_make_and_a_member_has_no_such_switch()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel);
        var week = await DrawnWeekAsync(factory, guests: 3);
        var ann = await ListedAsync(factory, week, "Ann");
        Assert.Null((await SwitchesAsync(ann)).OwnChanges);
        await factory.MakeManagerAsync(ann.Client, week.Weekly.Social.ClubId);
        Assert.False((await SwitchesAsync(ann)).OwnChanges);
        await HearOwnChangesAsync(ann, on: true);
        Assert.True((await SwitchesAsync(ann)).OwnChanges);

        await week.DrawAsync(by: ann.Client);
        await channel.WaitForAsync(1);
        // The gap she leaves is for whoever else runs it.
        (await ReplyAsync(week.Weekly, ann, "Out")).EnsureSuccessStatusCode();
        await factory.DisposeAsync();

        var heard = channel.Deliveries.Where(d => UsersOf(d.Recipients).Contains(ann.UserId));
        Assert.Equal(week.PlayingTitle, Assert.Single(heard).Message.Title);
    }

    [Fact]
    public async Task The_news_of_a_place_goes_once_anyone_it_names_has_lost_it()
    {
        await using var factory = new Factory();
        var week = await DrawnWeekAsync(factory, guests: 2);
        var dan = await ListedAsync(factory, week, "Dan");
        var cat = await ListedAsync(factory, week, "Cat", holder: dan);

        await week.DrawAsync();
        await KeepsAsync(dan, week.PlayingTitle);
        (await ReplyAsync(week.Weekly, cat, "Out")).EnsureSuccessStatusCode();
        // Dan's still playing, but it said Cat was too.
        await KeepsNoneAsync(dan);

        (await ReplyAsync(week.Weekly, cat, "In")).EnsureSuccessStatusCode();
        await week.DrawAsync();
        await KeepsAsync(dan, week.PlayingTitle);
        Assert.Equal(HttpStatusCode.NoContent, (await week.Manager.DeleteAsync($"{week.Weekly.Path}/draw")).StatusCode);
        await KeepsNoneAsync(dan);
    }

    [Fact]
    public async Task The_news_of_a_place_goes_when_the_uninvited_are_taken_off()
    {
        await using var factory = new Factory();
        var week = await DrawnWeekAsync(factory, guests: 2);
        var dan = await ListedAsync(factory, week, "Dan");
        var cat = await ListedAsync(factory, week, "Cat", holder: dan);
        await week.DrawAsync();
        await KeepsAsync(dan, week.PlayingTitle);
        var path = $"/socials/{week.Weekly.Social.SocialId}";
        (await week.Manager.PutAsync($"{path}/invitations/{dan.PlayerId}", null)).EnsureSuccessStatusCode();
        (await week.Manager.PutAsync($"{path}/invitations/{cat.PlayerId}", null)).EnsureSuccessStatusCode();
        var settings = (await week.Manager.GetFromJsonAsync<JsonObject>(path))!;
        settings["courtIds"] ??= new JsonArray([.. settings["courts"]!.AsArray().Select(c => c!["id"]!.DeepClone())]);
        settings["invitationOnly"] = true;
        Assert.Equal(HttpStatusCode.NoContent, (await week.Manager.PutAsJsonAsync(path, settings)).StatusCode);
        Assert.Contains((await InboxAsync(dan.Client, _ => true)).Notifications, n => n.Title == week.PlayingTitle);

        (await week.Manager.DeleteAsync($"{path}/invitations/{cat.PlayerId}")).EnsureSuccessStatusCode();

        Assert.DoesNotContain((await InboxAsync(dan.Client, _ => true)).Notifications, n => n.Title == week.PlayingTitle);
    }

    [Fact]
    public async Task Being_off_the_list_is_shown_until_theyre_on_it_again_and_not_after()
    {
        await using var factory = new Factory();
        var week = await DrawnWeekAsync(factory, guests: 1);
        var ann = await ListedAsync(factory, week, "Ann");

        await week.TakeOffAsync("Ann");
        await KeepsAsync(ann, week.TakenOffTitle);
        await week.Weekly.AddAsync(ann);
        await KeepsNoneAsync(ann);
        // Leaving by themselves doesn't bring it back.
        (await ReplyAsync(week.Weekly, ann, "Out")).EnsureSuccessStatusCode();
        await KeepsNoneAsync(ann);

        await week.Weekly.AddAsync(ann);
        await week.TakeOffAsync("Ann");
        await KeepsAsync(ann, week.TakenOffTitle);
        (await week.Manager.PostAsync($"/socials/{week.Weekly.Social.SocialId}/end", null)).EnsureSuccessStatusCode();
        await KeepsNoneAsync(ann);
    }

    [Fact]
    public async Task Being_off_the_list_outlasts_a_new_time_and_a_cancelled_week_which_only_the_list_hears_of()
    {
        await using var factory = new Factory();
        var week = await DrawnWeekAsync(factory, guests: 1);
        var ann = await ListedAsync(factory, week, "Ann");
        var bob = await ListedAsync(factory, week, "Bob");
        await week.TakeOffAsync("Ann");
        await KeepsAsync(ann, week.TakenOffTitle);

        await MoveWeekAsync(week.Weekly, "18:30", "20:30");
        await KeepsAsync(bob, MovedTitle(week.Weekly.Date, "18:30–20:30"));
        await KeepsAsync(ann, week.TakenOffTitle);
        await week.Weekly.CancelAsync();
        await KeepsAsync(bob, week.Weekly.OffTitle());
        await KeepsAsync(ann, week.TakenOffTitle);
    }

    [Fact]
    public async Task Being_off_the_list_is_kept_beside_news_of_the_Users_other_Player()
    {
        await using var factory = new Factory();
        var week = await DrawnWeekAsync(factory, guests: 3);
        var dan = await ListedAsync(factory, week, "Dan");
        var cat = await ListedAsync(factory, week, "Cat", holder: dan);
        await week.TakeOffAsync("Cat");
        await KeepsAsync(dan, week.TakenOffTitle);

        await week.DrawAsync();
        await InboxAsync(cat.Client, i => Titles(i).SequenceEqual(new[] { week.PlayingTitle, week.TakenOffTitle }.Order()));
        await week.TakeOffAsync("Dan");
        await InboxAsync(cat.Client, i => Titles(i).SequenceEqual([week.TakenOffTitle, week.TakenOffTitle]));

        static IEnumerable<string> Titles(GetNotificationsResponse inbox) => inbox.Notifications.Select(n => n.Title).Order();
    }

    [Fact]
    public async Task News_thats_no_longer_true_when_its_sent_says_nothing()
    {
        await using var factory = new Factory();
        var week = await DrawnWeekAsync(factory, guests: 4);
        var ann = await ListedAsync(factory, week, "Ann");
        var (socialId, date) = (week.Weekly.Social.SocialId, week.Weekly.Date);
        var given = new SocialPlaceGiven(socialId, date, [ann.PlayerId]);
        var lost = new SocialPlaceLost(socialId, date, [ann.PlayerId]);
        var takenOff = new SocialListTakenOff(socialId, date, ann.PlayerId);

        async Task<(bool Given, bool Lost, bool TakenOff)> SaysAsync() =>
            (await SaidAsync(factory, given) is not null, await SaidAsync(factory, lost) is not null, await SaidAsync(factory, takenOff) is not null);

        Assert.Equal((false, false, false), await SaysAsync());
        await week.DrawAsync();
        Assert.Equal((false, true, false), await SaysAsync());
        await week.GiveAsync(1, "Ann");
        Assert.Equal((true, false, false), await SaysAsync());
        await week.Weekly.CancelAsync();
        Assert.Equal((false, false, false), await SaysAsync());
        await week.Weekly.BringBackAsync();
        await week.TakeOffAsync("Ann");
        Assert.Equal((false, false, true), await SaysAsync());
        (await week.Manager.PostAsync($"/socials/{socialId}/end", null)).EnsureSuccessStatusCode();
        Assert.Equal((false, false, false), await SaysAsync());
    }

    [Fact]
    public async Task A_place_and_a_name_off_the_list_are_pushed_naming_nobody_and_no_social()
    {
        var push = new PushService();
        await using var factory = new Factory { Push = push };
        var week = await DrawnWeekAsync(factory, guests: 4);
        var ann = await ListedAsync(factory, week, "Ann");
        var device = await TurnOnAsync(ann.Client);
        await week.DrawAsync();

        await week.GiveAsync(1, "Ann");
        await UntilAsync(() => Task.FromResult(push.Pushes.Count == 1));
        await week.GiveAsync(1, "Guest 1");
        await UntilAsync(() => Task.FromResult(push.Pushes.Count == 2));
        await week.TakeOffAsync("Ann");
        await factory.DisposeAsync();

        Assert.Equal(
            ["You've got a place at a social", "You're back on a social's waiting list", "You've been taken off a social's list"],
            push.Pushes.Select(p => device.Read(p.Body).GetProperty("title").GetString()));
    }

    private static void StartWeek(Factory factory, Weekly weekly)
    {
        var start = weekly.Date.ToDateTime(new TimeOnly(19, 30));
        factory.Clock.Now = new DateTimeOffset(start, TimeZoneInfo.FindSystemTimeZoneById("Europe/London").GetUtcOffset(start)).ToUniversalTime();
    }
}
