using System.Net;
using System.Net.Http.Json;
using SocialTennis.Api.Features.Auth.Contracts;
using SocialTennis.Api.Features.Notifications.Contracts;
using SocialTennis.Api.Features.Players.Contracts;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>Someone waiting to be let into a Club: who hears, and how long they see it.</summary>
public partial class NotificationsTests
{
    /// <summary>A Club with its join link on, its Admin and one manager who hold no Player.</summary>
    private sealed record Joining(InvitedTo Club, HttpClient Admin)
    {
        public Guid Id => Club.ClubId;

        public HttpClient Manager => Club.Manager;

        public string Title(string name) => $"{name} is asking to join {Club.ClubName}";
    }

    private static async Task<Joining> JoiningAsync(Factory factory) =>
        new(await InvitationOnlySocialAsync(factory), await factory.AdminClientAsync());

    private static async Task<Guid> UserIdAsync(HttpClient client) =>
        (await client.GetFromJsonAsync<GetCurrentUserResponse>("/auth/me"))!.UserId;

    /// <summary>A Player for this User (a fresh one unless given), asking to join: let in already, or waiting.</summary>
    private static async Task<(HttpClient Client, Guid PlayerId)> AskAsync(Factory factory, Guid clubId, string name, HttpClient? by = null)
    {
        var client = by ?? await factory.CreateSignedInClientAsync($"{name.ToLowerInvariant()}-{Guid.NewGuid():N}@example.test");
        var created = await client.PostAsJsonAsync("/players", new { name });
        created.EnsureSuccessStatusCode();
        var playerId = (await created.Content.ReadFromJsonAsync<CreatePlayerResponse>())!.Id;
        (await factory.AskToJoinAsync(client, clubId, playerId)).EnsureSuccessStatusCode();
        return (client, playerId);
    }

    private static Task<HttpResponseMessage> ApproveAsync(Joining club, Guid playerId) =>
        club.Manager.PutAsync($"/clubs/{club.Id}/members/{playerId}/approval", null);

    private static async Task<int> CountAsync(HttpClient client, string title) =>
        (await InboxAsync(client, _ => true)).Notifications.Count(n => n.Title == title);

    [Fact]
    public async Task Someone_waiting_to_join_tells_the_Clubs_managers_and_Admins_once_and_nobody_else()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel) { Approvals = true };
        var club = await JoiningAsync(factory);
        // Runs its Socials, or another Club: neither answers for this one's members.
        // Let in by an invite, the helper never waits.
        var helperEmail = $"helper-{Guid.NewGuid():N}@example.test";
        (await club.Manager.PostAsJsonAsync($"/clubs/{club.Id}/invites", new { email = helperEmail })).EnsureSuccessStatusCode();
        var helper = await factory.CreateSignedInClientAsync(helperEmail);
        await AskAsync(factory, club.Id, "Hal", by: helper);
        (await club.Manager.PutAsync($"/clubs/{club.Id}/social-managers/{await UserIdAsync(helper)}", null)).EnsureSuccessStatusCode();
        var other = await InvitationOnlySocialAsync(factory);
        // An Admin by role, beside the one by setting.
        var granted = await UserIdAsync(await factory.CreateSignedInClientAsync($"granted-{Guid.NewGuid():N}@example.test"));
        (await club.Admin.PutAsync($"/users/{granted}/roles/Admin", null)).EnsureSuccessStatusCode();

        var (ann, playerId) = await AskAsync(factory, club.Id, "Ann");
        await channel.WaitForAsync(1);
        // Asked again, it's the same request.
        (await factory.AskToJoinAsync(ann, club.Id, playerId)).EnsureSuccessStatusCode();
        (await ApproveAsync(club, playerId)).EnsureSuccessStatusCode();
        // In already, so her next Player is let in at once.
        await AskAsync(factory, club.Id, "Abe", by: ann);
        Guid[] running = [await UserIdAsync(club.Manager), await UserIdAsync(club.Admin), granted];
        Guid[] others = [await UserIdAsync(helper), await UserIdAsync(other.Manager), await UserIdAsync(ann)];
        (await club.Admin.DeleteAsync($"/users/{granted}/roles/Admin")).EnsureSuccessStatusCode();
        await factory.DisposeAsync();

        var (message, told) = Assert.Single(channel.Deliveries);
        var heard = UsersOf(told).ToList();
        // Admins other tests made share the database, so they hear too.
        Assert.All(running, id => Assert.Single(heard, id));
        Assert.All(others, id => Assert.DoesNotContain(id, heard));
        Assert.Equal(club.Title("Ann"), message.Title);
        Assert.Equal(["They can't play there until a manager answers.", "Approve them if you know them, or decline."], message.Lines);
        Assert.Equal(new NotificationLink("See who's asking", $"/manage/clubs/{club.Id}#asking"), message.Link);
        Assert.Equal("Someone's asking to join your club", message.LockScreen);
    }

    [Fact]
    public async Task A_manager_who_asks_for_their_own_Player_isnt_told()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel) { Approvals = true };
        var club = await JoiningAsync(factory);

        // Running the Club isn't being in it, so the Player waits like anyone's.
        await AskAsync(factory, club.Id, "Moe", by: club.Manager);
        await channel.WaitForAsync(1);
        var manager = await UserIdAsync(club.Manager);
        await factory.DisposeAsync();

        Assert.DoesNotContain(manager, UsersOf(Assert.Single(channel.Deliveries).Recipients));
    }

    [Fact]
    public async Task It_goes_for_everyone_once_the_request_is_answered_or_taken_back()
    {
        await using var factory = new Factory { Approvals = true };
        var club = await JoiningAsync(factory);
        var (_, ann) = await AskAsync(factory, club.Id, "Ann");
        var (_, bob) = await AskAsync(factory, club.Id, "Bob");
        var (cat, catId) = await AskAsync(factory, club.Id, "Cat");
        await InboxAsync(club.Manager, i => i.Notifications.Count == 3);
        foreach (var name in (string[])["Ann", "Bob", "Cat"])
        {
            await InboxAsync(club.Admin, i => i.Notifications.Any(n => n.Title == club.Title(name)));
        }

        // The manager approves Ann and declines Bob, and Cat thinks again.
        (await ApproveAsync(club, ann)).EnsureSuccessStatusCode();
        (await club.Manager.DeleteAsync($"/clubs/{club.Id}/members/{bob}")).EnsureSuccessStatusCode();
        (await cat.DeleteAsync($"/players/{catId}/clubs/{club.Id}")).EnsureSuccessStatusCode();

        Assert.Empty((await InboxAsync(club.Manager, _ => true)).Notifications);
        Assert.Equal(0, (await club.Manager.GetFromJsonAsync<GetUnreadNotificationCountResponse>("/notifications/unread-count"))!.Unread);
        foreach (var name in (string[])["Ann", "Bob", "Cat"])
        {
            Assert.Equal(0, await CountAsync(club.Admin, club.Title(name)));
        }
    }

    [Fact]
    public async Task Someone_who_stops_running_the_Club_sees_who_waits_no_more_and_has_no_switch_for_it()
    {
        await using var factory = new Factory { Approvals = true };
        var club = await JoiningAsync(factory);
        await AskAsync(factory, club.Id, "Ann");
        await InboxAsync(club.Manager, i => i.Notifications is [var only] && only.Title == club.Title("Ann"));
        Assert.True((await club.Manager.GetFromJsonAsync<GetNotificationPreferenceResponse>("/notifications/preference"))!.Managing);
        Assert.True((await club.Admin.GetFromJsonAsync<GetNotificationPreferenceResponse>("/notifications/preference"))!.Managing);

        (await club.Admin.DeleteAsync($"/clubs/{club.Id}/managers/{await UserIdAsync(club.Manager)}")).EnsureSuccessStatusCode();

        Assert.Empty((await InboxAsync(club.Manager, _ => true)).Notifications);
        Assert.Null((await club.Manager.GetFromJsonAsync<GetNotificationPreferenceResponse>("/notifications/preference"))!.Managing);
    }

    [Fact]
    public async Task A_manager_who_turned_their_group_off_hears_of_nobody_waiting()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel) { Approvals = true };
        var club = await JoiningAsync(factory);
        var manager = await UserIdAsync(club.Manager);
        Assert.Equal(
            HttpStatusCode.NoContent,
            (await club.Manager.PutAsJsonAsync("/notifications/preference/groups/Managing", new { on = false })).StatusCode);

        await AskAsync(factory, club.Id, "Ann");
        await channel.WaitForAsync(1);
        await factory.DisposeAsync();

        // The Admin's is on.
        Assert.DoesNotContain(manager, UsersOf(Assert.Single(channel.Deliveries).Recipients));
    }

    [Fact]
    public async Task Each_one_waiting_is_pushed_apart_naming_nobody()
    {
        var push = new PushService();
        await using var factory = new Factory { Push = push, Approvals = true };
        var club = await JoiningAsync(factory);
        var device = await TurnOnAsync(club.Manager);

        await AskAsync(factory, club.Id, "Ann");
        await AskAsync(factory, club.Id, "Bob");
        await factory.DisposeAsync();

        var pushes = push.Pushes.Where(p => p.Address == device.Address).ToList();
        Assert.Equal(2, pushes.Count);
        Assert.All(pushes, p => Assert.Equal("Someone's asking to join your club", device.Read(p.Body).GetProperty("title").GetString()));
        Assert.Equal(2, pushes.Select(p => p.Topic).Distinct().Count());
        Assert.All(pushes, p => Assert.InRange(p.Topic!.Length, 1, 32));
    }
}
