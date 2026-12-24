using System.Net;
using System.Net.Http.Json;
using Microsoft.Extensions.DependencyInjection;
using SocialTennis.Api.Features.Notifications.Contracts;
using SocialTennis.Api.Features.Socials.Contracts;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>A Social's week cancelled, or brought back: who on its list hears, and what stays in the app.</summary>
public partial class NotificationsTests
{
    /// <summary>A Social open to its Club, the week open for replies, and the one after it.</summary>
    private sealed record Weekly(InvitedTo Social, DateOnly Date, DateOnly Next)
    {
        public string Path => PathOf(Date);

        public string PathOf(DateOnly date) => $"/socials/{Social.SocialId}/sessions/{date:yyyy-MM-dd}";

        public async Task AddAsync(Member member, DateOnly? date = null) =>
            (await Social.Manager.PutAsync($"{PathOf(date ?? Date)}/list/players/{member.PlayerId}", null)).EnsureSuccessStatusCode();

        public async Task CancelAsync(DateOnly? date = null) =>
            Assert.Equal(HttpStatusCode.NoContent, (await Social.Manager.PutAsync($"{PathOf(date ?? Date)}/cancelled", null)).StatusCode);

        public async Task BringBackAsync() =>
            Assert.Equal(HttpStatusCode.NoContent, (await Social.Manager.DeleteAsync($"{Path}/cancelled")).StatusCode);

        public string OffTitle(DateOnly? date = null) => $"Secret Social is off on {When((date ?? Date).Month, (date ?? Date).Day)}";

        public string BackTitle => $"Secret Social is back on: {When(Date.Month, Date.Day)}";
    }

    private static async Task<Weekly> WeeklyAsync(Factory factory)
    {
        var social = await InvitationOnlySocialAsync(factory, invitationOnly: false);
        var weeks = (await social.Manager.GetFromJsonAsync<GetSocialSessionsResponse>($"/socials/{social.SocialId}/sessions"))!.Sessions;
        return new Weekly(social, weeks[0].Date, weeks[1].Date);
    }

    private static Task<HttpResponseMessage> ReplyAsync(Weekly weekly, Member member, string answer) =>
        member.Client.PutAsJsonAsync($"{weekly.Path}/replies/{member.PlayerId}", new { answer, happyToPlaySingles = false });

    [Fact]
    public async Task Cancelling_a_week_and_bringing_it_back_tell_everyone_on_its_list_once_each()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel);
        var weekly = await WeeklyAsync(factory);
        var (social, clubId) = (weekly.Social, weekly.Social.ClubId);
        var ann = await MemberAsync(factory, social.Manager, clubId, "Ann");
        var bob = await MemberAsync(factory, social.Manager, clubId, "Bob");
        var cat = await MemberAsync(factory, social.Manager, clubId, "Cat");
        var dan = await MemberAsync(factory, social.Manager, clubId, "Dan", holder: cat);
        var eve = await MemberAsync(factory, social.Manager, clubId, "Eve");
        // Never replied, so never told.
        await MemberAsync(factory, social.Manager, clubId, "Fay");
        await weekly.AddAsync(ann);
        await weekly.AddAsync(cat);
        await weekly.AddAsync(dan);
        (await ReplyAsync(weekly, bob, "Maybe")).EnsureSuccessStatusCode();
        (await ReplyAsync(weekly, eve, "Out")).EnsureSuccessStatusCode();

        await weekly.CancelAsync();
        await channel.WaitForAsync(1);
        // Again changes nothing, and tells nobody.
        await weekly.CancelAsync();
        await weekly.BringBackAsync();
        await channel.WaitForAsync(2);
        await weekly.BringBackAsync();
        await factory.DisposeAsync();

        Assert.Equal(2, channel.Deliveries.Count);
        var (off, told) = channel.Deliveries.First();
        Assert.Equal(new[] { ann.UserId, bob.UserId, cat.UserId }.Order(), UsersOf(told).Order());
        var day = When(weekly.Date.Month, weekly.Date.Day);
        Assert.Equal(weekly.OffTitle(), off.Title);
        Assert.Equal(
            [$"Secret Social at {social.ClubName} won't be played on {day}.", "Its list stays as it is, in case it's back on."], off.Lines);
        Assert.Equal(new NotificationLink("See the week", $"/socials/{social.SocialId}/weeks/{weekly.Date:yyyy-MM-dd}"), off.Link);
        var (back, toldBack) = channel.Deliveries.Last();
        Assert.Equal(UsersOf(told).Order(), UsersOf(toldBack).Order());
        Assert.Equal(weekly.BackTitle, back.Title);
        Assert.Equal(
            [$"Secret Social at {social.ClubName} was off on {day}. Now it's on again, 19:00–21:00.", "The list is as it was, so check you can still play."],
            back.Lines);
    }

    [Fact]
    public async Task A_week_changed_back_before_its_news_is_sent_says_nothing()
    {
        await using var factory = new Factory();
        var weekly = await WeeklyAsync(factory);
        var off = new SocialWeekCancelled(weekly.Social.SocialId, weekly.Date, BackOn: false);
        var back = off with { BackOn = true };

        async Task<bool> SaysAsync(SocialWeekCancelled queued)
        {
            await using var scope = factory.Services.CreateAsyncScope();
            var composer = scope.ServiceProvider.GetServices<INotificationComposer>().Single(c => c.Kind == typeof(SocialWeekCancelled));
            return await composer.ComposeAsync(queued, CancellationToken.None) is not null;
        }

        await weekly.CancelAsync();
        Assert.Equal((true, false), (await SaysAsync(off), await SaysAsync(back)));
        await weekly.BringBackAsync();
        Assert.Equal((false, true), (await SaysAsync(off), await SaysAsync(back)));
        (await weekly.Social.Manager.PostAsync($"/socials/{weekly.Social.SocialId}/end", null)).EnsureSuccessStatusCode();
        Assert.Equal((false, false), (await SaysAsync(off), await SaysAsync(back)));
    }

    [Fact]
    public async Task Each_cancelled_week_is_kept_and_a_week_back_on_replaces_its_own_alone()
    {
        await using var factory = new Factory();
        var weekly = await WeeklyAsync(factory);
        var ann = await MemberAsync(factory, weekly.Social.Manager, weekly.Social.ClubId, "Ann");
        await weekly.AddAsync(ann);

        await weekly.CancelAsync();
        // The week after takes names now.
        await weekly.AddAsync(ann, weekly.Next);
        await weekly.CancelAsync(weekly.Next);
        await InboxAsync(ann.Client, i => i.Notifications.Count == 2);
        await weekly.BringBackAsync();

        var inbox = await InboxAsync(ann.Client, i => i.Notifications.Any(n => n.Title == weekly.BackTitle));
        Assert.Equal(new[] { weekly.BackTitle, weekly.OffTitle(weekly.Next) }.Order(), inbox.Notifications.Select(n => n.Title).Order());
    }

    [Fact]
    public async Task A_manager_on_the_list_who_brings_back_a_week_another_cancelled_isnt_told_and_keeps_no_old_news()
    {
        await using var factory = new Factory();
        var weekly = await WeeklyAsync(factory);
        var ann = await MemberAsync(factory, weekly.Social.Manager, weekly.Social.ClubId, "Ann");
        var bob = await MemberAsync(factory, weekly.Social.Manager, weekly.Social.ClubId, "Bob");
        await factory.MakeManagerAsync(bob.Client, weekly.Social.ClubId);
        await weekly.AddAsync(ann);
        await weekly.AddAsync(bob);
        await weekly.CancelAsync();
        await InboxAsync(bob.Client, i => i.Notifications is [var only] && only.Title == weekly.OffTitle());

        (await bob.Client.DeleteAsync($"{weekly.Path}/cancelled")).EnsureSuccessStatusCode();

        // Ann's and Bob's would be kept together, so once she has hers, he has none to come.
        await InboxAsync(ann.Client, i => i.Notifications is [var only] && only.Title == weekly.BackTitle);
        Assert.Empty((await InboxAsync(bob.Client, _ => true)).Notifications);
    }

    [Fact]
    public async Task A_cancelled_week_is_shown_while_a_Player_of_theirs_is_on_its_list_and_in_the_Club()
    {
        await using var factory = new Factory();
        var weekly = await WeeklyAsync(factory);
        var manager = weekly.Social.Manager;
        var ann = await MemberAsync(factory, manager, weekly.Social.ClubId, "Ann");
        var bob = await MemberAsync(factory, manager, weekly.Social.ClubId, "Bob");
        await weekly.AddAsync(ann);
        await weekly.AddAsync(bob);
        await weekly.CancelAsync();
        await weekly.BringBackAsync();
        foreach (var member in (Member[])[ann, bob])
        {
            await InboxAsync(member.Client, i => i.Notifications is [var only] && only.Title == weekly.BackTitle);
        }

        (await ReplyAsync(weekly, ann, "Out")).EnsureSuccessStatusCode();
        Assert.Empty((await InboxAsync(ann.Client, _ => true)).Notifications);
        Assert.Equal(0, await UnreadAsync(ann));

        (await manager.DeleteAsync($"/clubs/{weekly.Social.ClubId}/members/{bob.PlayerId}")).EnsureSuccessStatusCode();
        Assert.Empty((await InboxAsync(bob.Client, _ => true)).Notifications);
    }

    [Fact]
    public async Task A_cancelled_week_is_pushed_and_its_return_takes_its_place_naming_nobody()
    {
        var push = new PushService();
        await using var factory = new Factory { Push = push };
        var weekly = await WeeklyAsync(factory);
        var ann = await MemberAsync(factory, weekly.Social.Manager, weekly.Social.ClubId, "Ann");
        await weekly.AddAsync(ann);
        var device = await TurnOnAsync(ann.Client);

        await weekly.CancelAsync();
        await UntilAsync(() => Task.FromResult(push.Pushes.Count == 1));
        await weekly.BringBackAsync();
        await UntilAsync(() => Task.FromResult(push.Pushes.Count == 2));
        // The week after opened meanwhile, and stays open.
        await weekly.AddAsync(ann, weekly.Next);
        await weekly.CancelAsync(weekly.Next);
        await factory.DisposeAsync();

        var pushes = push.Pushes.ToArray();
        Assert.Equal(3, pushes.Length);
        var path = $"/socials/{weekly.Social.SocialId}/weeks/{weekly.Date:yyyy-MM-dd}";
        Assert.Equal($$"""{"title":"A week of your social is off","path":"{{path}}","tag":"{{pushes[0].Topic}}"}""", device.Read(pushes[0].Body).GetRawText());
        Assert.Equal($$"""{"title":"A week of your social is back on","path":"{{path}}","tag":"{{pushes[1].Topic}}"}""", device.Read(pushes[1].Body).GetRawText());
        // One topic a week, so a phone that was off shows only a week's latest, and no other week's in its place.
        Assert.Equal(pushes[0].Topic, pushes[1].Topic);
        Assert.NotEqual(pushes[1].Topic, pushes[2].Topic);
        Assert.InRange(pushes[0].Topic!.Length, 1, 32);
    }
}
