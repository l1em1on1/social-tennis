using System.Net.Http.Json;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Coaching.Contracts;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.IntegrationTests;

public partial class NotificationsTests
{
    private sealed record CoachingWeekly(HttpClient Manager, Guid ClubId, Guid SessionId, DateOnly Date, string Name)
    {
        private string Path => $"/clubs/{ClubId}/coaching/sessions/{SessionId}/weeks/{Date:yyyy-MM-dd}";

        public async Task SaysAsync(Member member, string answer) =>
            (await member.Client.PutAsJsonAsync($"{Path}/players/{member.PlayerId}", new { answer })).EnsureSuccessStatusCode();

        public async Task CallOffAsync(HttpClient? by = null) => (await (by ?? Manager).PutAsync($"{Path}/cancelled", null)).EnsureSuccessStatusCode();

        public async Task BringBackAsync() => (await Manager.DeleteAsync($"{Path}/cancelled")).EnsureSuccessStatusCode();

        public string OffTitle => $"{Name} is off on {When(Date.Month, Date.Day)}";

        public string BackTitle => $"{Name} is back on: {When(Date.Month, Date.Day)}";
    }

    private static async Task<CoachingWeekly> CoachingAsync(Factory factory)
    {
        var clubId = await factory.NewClubAsync();
        return await CoachingAsync(factory, await factory.CreateManagerClientAsync(clubId), clubId, "Aces");
    }

    private static async Task<CoachingWeekly> CoachingAsync(Factory factory, HttpClient manager, Guid clubId, string name)
    {
        var date = DateOnly.FromDateTime(factory.Clock.Now.UtcDateTime).AddDays(1);
        var created = await manager.PostAsJsonAsync($"/clubs/{clubId}/coaching/sessions", new
        {
            name,
            audience = "Adults",
            weekday = Weekdays.Of(date).ToString(),
            startTime = "18:00",
            endTime = "19:00",
        });
        created.EnsureSuccessStatusCode();
        return new CoachingWeekly(manager, clubId, (await created.Content.ReadFromJsonAsync<CreateCoachingSessionResponse>())!.Id, date, name);
    }

    [Fact]
    public async Task Coaching_called_off_and_back_on_tells_those_in_or_a_maybe_once_each_and_not_who_did_it()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel);
        var coaching = await CoachingAsync(factory);
        var (manager, clubId) = (coaching.Manager, coaching.ClubId);
        var ann = await MemberAsync(factory, manager, clubId, "Ann");
        var bob = await MemberAsync(factory, manager, clubId, "Bob", holder: ann);
        var cat = await MemberAsync(factory, manager, clubId, "Cat");
        var dan = await MemberAsync(factory, manager, clubId, "Dan");
        // Never said, so never told.
        await MemberAsync(factory, manager, clubId, "Eve");
        (await manager.PutAsync($"/clubs/{clubId}/coaching-managers/{dan.UserId}", null)).EnsureSuccessStatusCode();
        foreach (var member in new[] { ann, bob, cat, dan })
        {
            await coaching.SaysAsync(member, "In");
        }

        var fay = await MemberAsync(factory, manager, clubId, "Fay");
        await coaching.SaysAsync(fay, "Maybe");
        await coaching.SaysAsync(cat, "Out");
        await coaching.CallOffAsync(by: dan.Client);
        await channel.WaitForAsync(1);
        await coaching.CallOffAsync();
        await coaching.BringBackAsync();
        await channel.WaitForAsync(2);
        await factory.DisposeAsync();

        Assert.Equal(2, channel.Deliveries.Count);
        var (off, told) = channel.Deliveries.First();
        Assert.Equal((coaching.OffTitle, "Your coaching is off"), (off.Title, off.LockScreen));
        Assert.Equal(new[] { ann.UserId, fay.UserId }.Order(), UsersOf(told).Order());
        Assert.Equal(new NotificationLink("See coaching", "/coaching"), off.Link);
        var (back, toldBack) = channel.Deliveries.Last();
        Assert.Equal(coaching.BackTitle, back.Title);
        Assert.Contains("18:00–19:00", back.Lines[0]);
        Assert.Equal(new[] { ann.UserId, dan.UserId, fay.UserId }.Order(), UsersOf(toldBack).Order());
    }

    [Fact]
    public async Task Coaching_news_is_kept_for_each_session_on_one_day_and_gone_for_someone_no_longer_in()
    {
        await using var factory = new Factory();
        var aces = await CoachingAsync(factory);
        var drills = await CoachingAsync(factory, aces.Manager, aces.ClubId, "Drills");
        var ann = await MemberAsync(factory, aces.Manager, aces.ClubId, "Ann");
        await aces.SaysAsync(ann, "In");
        await drills.SaysAsync(ann, "Maybe");

        await aces.CallOffAsync();
        await drills.CallOffAsync();
        await InboxAsync(ann.Client, i => i.Notifications.Count == 2);
        await aces.BringBackAsync();
        await InboxAsync(ann.Client, i => i.Notifications.Count == 2 && i.Notifications.Any(n => n.Title == aces.BackTitle));

        await aces.SaysAsync(ann, "Out");
        Assert.Equal(drills.OffTitle, Assert.Single((await InboxAsync(ann.Client, _ => true)).Notifications).Title);
        Assert.Equal(aces.BackTitle, Assert.Single(await PastAsync(ann.Client)).Title);

        (await aces.Manager.DeleteAsync($"/clubs/{aces.ClubId}/members/{ann.PlayerId}")).EnsureSuccessStatusCode();
        Assert.Empty(await PastAsync(ann.Client));
    }
}
