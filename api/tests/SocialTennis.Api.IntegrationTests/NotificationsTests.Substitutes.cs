using System.Net.Http.Json;
using Microsoft.Extensions.DependencyInjection;
using SocialTennis.Api.Features.Leagues.Contracts;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>Someone named as a Substitute in a League Game, or no longer needed: who hears, and what stays in the app.</summary>
public partial class NotificationsTests
{
    private const string NamedTitle = "You're in as a sub";

    private const string NotNeededTitle = "You're not needed as a sub any more";

    private static string StandInPath(Guid gameId, Member acting, Member replaced) =>
        $"/games/{gameId}/players/{acting.PlayerId}/substitutes/{replaced.PlayerId}";

    private static async Task NameAsync(Guid gameId, Member acting, Member replaced, Member substitute) =>
        (await acting.Client.PutAsJsonAsync(StandInPath(gameId, acting, replaced), new { substituteId = substitute.PlayerId })).EnsureSuccessStatusCode();

    private static async Task TakeOutAsync(Guid gameId, Member acting, Member replaced) =>
        (await acting.Client.DeleteAsync(StandInPath(gameId, acting, replaced))).EnsureSuccessStatusCode();

    [Fact]
    public async Task A_Substitute_is_told_theyre_named_and_when_another_takes_their_place_or_the_regular_plays_after_all()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel);
        var game = await GameAsync(factory);
        var (una, vic) = (game.Members[0], game.Members[1]);
        var sam = await MemberAsync(factory, game.Manager, game.ClubId, "Sam");
        var tia = await MemberAsync(factory, game.Manager, game.ClubId, "Tia");

        await NameAsync(game.GameId, vic, vic, sam);
        await channel.WaitForAsync(1);
        // The same one again changes nothing, and tells nobody.
        await NameAsync(game.GameId, vic, vic, sam);
        await NameAsync(game.GameId, vic, vic, tia);
        await channel.WaitForAsync(3);
        await TakeOutAsync(game.GameId, vic, vic);
        await channel.WaitForAsync(4);
        await TakeOutAsync(game.GameId, vic, vic);
        await factory.DisposeAsync();

        Assert.Equal(
            [(NamedTitle, sam.UserId), (NotNeededTitle, sam.UserId), (NamedTitle, tia.UserId), (NotNeededTitle, tia.UserId)],
            channel.Deliveries.Select(d => (d.Message.Title, Assert.Single(UsersOf(d.Recipients)))));
        var (named, notNeeded) = (channel.Deliveries.First().Message, channel.Deliveries.ElementAt(1).Message);
        Assert.Equal(["Sam is playing for Vic.", "Una v Sam", "There's no date for it yet."], named.Lines.Take(3));
        Assert.StartsWith("Summer Ladder, ", named.Lines[3], StringComparison.Ordinal);
        Assert.Equal(new NotificationLink("See the game", $"/games/{game.GameId}"), named.Link);
        Assert.Equal(["Sam was going to stand in, and doesn't need to now.", "Una v Tia"], notNeeded.Lines.Take(2));
        // Sam isn't in the League, so can't see the Game any more.
        Assert.Equal(new NotificationLink("See your games", "/"), notNeeded.Link);
    }

    [Fact]
    public async Task A_manager_names_one_for_a_Game_with_a_date_and_someone_who_names_themselves_isnt_told()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel);
        var game = await GameAsync(factory);
        var (una, vic) = (game.Members[0], game.Members[1]);
        var sam = await MemberAsync(factory, game.Manager, game.ClubId, "Sam");
        await factory.MakeManagerAsync(sam.Client, game.ClubId);
        (await ArrangeAsync(una, game.GameId, Day(7, 20))).EnsureSuccessStatusCode();
        await channel.WaitForAsync(1);
        var path = $"/games/{game.GameId}/substitutes/{vic.PlayerId}";

        (await sam.Client.PutAsJsonAsync(path, new { substituteId = sam.PlayerId })).EnsureSuccessStatusCode();
        (await sam.Client.DeleteAsync(path)).EnsureSuccessStatusCode();
        (await game.Manager.PutAsJsonAsync(path, new { substituteId = sam.PlayerId })).EnsureSuccessStatusCode();
        await factory.DisposeAsync();

        Assert.Equal(2, channel.Deliveries.Count);
        var (message, told) = channel.Deliveries.Last();
        Assert.Equal([sam.UserId], UsersOf(told));
        Assert.Equal($"{NamedTitle}: {When(7, 20, "18:30")}", message.Title);
        Assert.Equal(When(7, 20, "18:30"), message.Lines[2]);
    }

    [Fact]
    public async Task Only_the_latest_of_named_and_not_needed_is_in_the_app_and_a_moved_date_leaves_not_needed_there()
    {
        await using var factory = new Factory();
        var game = await GameAsync(factory);
        var (una, vic) = (game.Members[0], game.Members[1]);
        var sam = await MemberAsync(factory, game.Manager, game.ClubId, "Sam");

        await NameAsync(game.GameId, vic, vic, sam);
        await InboxAsync(sam.Client, i => i.Notifications is [var only] && only.Title == NamedTitle);
        await TakeOutAsync(game.GameId, vic, vic);
        await InboxAsync(sam.Client, i => i.Notifications is [var only] && only.Title == NotNeededTitle);

        // Una moves the date: Vic hears, and Sam still isn't needed.
        await AgreeAsync(una, game.GameId, 20);
        await InboxAsync(vic.Client, i => i.Notifications.Count == 1);
        Assert.Equal(NotNeededTitle, Assert.Single((await InboxAsync(sam.Client, _ => true)).Notifications).Title);
        Assert.Equal(1, await UnreadAsync(sam));

        await NameAsync(game.GameId, vic, vic, sam);
        await InboxAsync(sam.Client, i => i.Notifications is [var only] && only.Title.StartsWith($"{NamedTitle}: ", StringComparison.Ordinal));

        await TakeOutAsync(game.GameId, vic, vic);
        await InboxAsync(sam.Client, i => i.Notifications is [var only] && only.Title == NotNeededTitle);
        (await game.Manager.DeleteAsync($"/clubs/{game.ClubId}/members/{sam.PlayerId}")).EnsureSuccessStatusCode();
        Assert.Empty((await InboxAsync(sam.Client, _ => true)).Notifications);
    }

    [Fact]
    public async Task News_that_isnt_so_by_the_time_its_sent_says_nothing()
    {
        await using var factory = new Factory();
        var game = await GameAsync(factory);
        var vic = game.Members[1];
        var sam = await MemberAsync(factory, game.Manager, game.ClubId, "Sam");
        var named = new SubstituteNamed(game.GameId, sam.PlayerId, vic.PlayerId);
        var notNeeded = new SubstituteNotNeeded(game.GameId, sam.PlayerId);

        async Task<bool> SaysAsync(Notification queued)
        {
            await using var scope = factory.Services.CreateAsyncScope();
            var composer = scope.ServiceProvider.GetServices<INotificationComposer>().Single(c => c.Kind == queued.GetType());
            return await composer.ComposeAsync(queued, CancellationToken.None) is not null;
        }

        Assert.Equal((false, true), (await SaysAsync(named), await SaysAsync(notNeeded)));
        await NameAsync(game.GameId, vic, vic, sam);
        Assert.Equal((true, false), (await SaysAsync(named), await SaysAsync(notNeeded)));
    }

    [Fact]
    public async Task A_new_partner_playing_instead_tells_the_Substitute_and_the_partner_who_was_one_isnt()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel);
        var game = await GameAsync(factory, doubles: true);
        var (ann, bob) = (game.Members[0], game.Members[1]);
        var sam = await MemberAsync(factory, game.Manager, game.ClubId, "Sam");
        var tia = await MemberAsync(factory, game.Manager, game.ClubId, "Tia");
        var team = await TeamOfAsync(game, ann);

        async Task SwapInAsync(Member leaving, Member partner) =>
            (await game.Manager.PutAsJsonAsync(
                $"/leagues/{game.LeagueId}/teams/{team}/partner", new { leavingPlayerId = leaving.PlayerId, newPlayerId = partner.PlayerId }))
                .EnsureSuccessStatusCode();

        await NameAsync(game.GameId, ann, bob, sam);
        await channel.WaitForAsync(1);
        await SwapInAsync(bob, tia);
        await channel.WaitForAsync(2);
        // Sam stands in for Tia, and then is the partner: they play, so there's nothing to tell.
        await NameAsync(game.GameId, ann, tia, sam);
        await channel.WaitForAsync(3);
        await SwapInAsync(tia, sam);
        await factory.DisposeAsync();

        Assert.Equal([NamedTitle, NotNeededTitle, NamedTitle], channel.Deliveries.Select(d => d.Message.Title));
        Assert.All(channel.Deliveries, d => Assert.Equal([sam.UserId], UsersOf(d.Recipients)));
        // A pair's names come in no set order here.
        var side = channel.Deliveries.ElementAt(1).Message.Lines[1].Split(" v ")[0];
        Assert.Equal(["Ann", "Tia"], side.Split(" & ").Order());
    }

    [Fact]
    public async Task One_not_needed_who_is_swapped_in_as_the_new_partner_isnt_told_so_any_more()
    {
        await using var factory = new Factory();
        var game = await GameAsync(factory, doubles: true);
        var (ann, bob) = (game.Members[0], game.Members[1]);
        var sam = await MemberAsync(factory, game.Manager, game.ClubId, "Sam");
        await NameAsync(game.GameId, ann, bob, sam);
        await TakeOutAsync(game.GameId, ann, bob);
        await InboxAsync(sam.Client, i => i.Notifications.Any(n => n.Title == NotNeededTitle));

        var team = await TeamOfAsync(game, ann);
        (await game.Manager.PutAsJsonAsync(
            $"/leagues/{game.LeagueId}/teams/{team}/partner", new { leavingPlayerId = bob.PlayerId, newPlayerId = sam.PlayerId }))
            .EnsureSuccessStatusCode();

        Assert.Empty((await InboxAsync(sam.Client, _ => true)).Notifications);
    }

    [Fact]
    public async Task A_Substitute_swapped_in_as_the_new_partner_isnt_told_theyre_one_any_more()
    {
        await using var factory = new Factory();
        var game = await GameAsync(factory, doubles: true);
        var (ann, bob) = (game.Members[0], game.Members[1]);
        var sam = await MemberAsync(factory, game.Manager, game.ClubId, "Sam");
        await NameAsync(game.GameId, ann, bob, sam);
        await InboxAsync(sam.Client, i => i.Notifications is [var only] && only.Title == NamedTitle);

        (await game.Manager.PutAsJsonAsync(
            $"/leagues/{game.LeagueId}/teams/{await TeamOfAsync(game, ann)}/partner",
            new { leavingPlayerId = bob.PlayerId, newPlayerId = sam.PlayerId })).EnsureSuccessStatusCode();

        Assert.Empty((await InboxAsync(sam.Client, _ => true)).Notifications);
    }

    [Fact]
    public async Task A_User_holding_the_regular_and_the_Substitute_sees_only_what_still_holds()
    {
        await using var factory = new Factory();
        var game = await GameAsync(factory);
        var vic = game.Members[1];
        var sam = await MemberAsync(factory, game.Manager, game.ClubId, "Sam", holder: vic);
        var path = $"/games/{game.GameId}/substitutes/{vic.PlayerId}";

        (await game.Manager.PutAsJsonAsync(path, new { substituteId = sam.PlayerId })).EnsureSuccessStatusCode();
        await InboxAsync(vic.Client, i => i.Notifications is [var only] && only.Title == NamedTitle);
        (await game.Manager.DeleteAsync(path)).EnsureSuccessStatusCode();
        await InboxAsync(vic.Client, i => i.Notifications is [var only] && only.Title == NotNeededTitle);

        // Taken out by themselves, there's no news to come, and the old goes.
        (await game.Manager.PutAsJsonAsync(path, new { substituteId = sam.PlayerId })).EnsureSuccessStatusCode();
        await InboxAsync(vic.Client, i => i.Notifications is [var only] && only.Title == NamedTitle);
        await TakeOutAsync(game.GameId, vic, vic);
        Assert.Empty((await InboxAsync(vic.Client, _ => true)).Notifications);
    }

    [Fact]
    public async Task A_Game_that_wont_be_played_tells_a_Substitute_nothing_and_hides_what_it_told()
    {
        var channel = new RecordingChannel(DeliveryChannel.Push);
        await using var factory = new Factory(true, channel);
        await using var inApp = new Factory();
        var off = await GameAsync(factory);
        var sam = await MemberAsync(factory, off.Manager, off.ClubId, "Sam");
        await WithdrawAsync(off, off.Members[0]);
        // Allowed, though Una has withdrawn, so the Game won't be played.
        await NameAsync(off.GameId, off.Members[1], off.Members[1], sam);
        await TakeOutAsync(off.GameId, off.Members[1], off.Members[1]);
        await factory.DisposeAsync();
        Assert.Empty(channel.Deliveries);

        var on = await GameAsync(inApp);
        var tia = await MemberAsync(inApp, on.Manager, on.ClubId, "Tia");
        await NameAsync(on.GameId, on.Members[1], on.Members[1], tia);
        await TakeOutAsync(on.GameId, on.Members[1], on.Members[1]);
        await InboxAsync(tia.Client, i => i.Notifications.Any(n => n.Title == NotNeededTitle));
        await WithdrawAsync(on, on.Members[0]);
        Assert.Empty((await InboxAsync(tia.Client, _ => true)).Notifications);

        static async Task WithdrawAsync(Arranged game, Member member) =>
            (await game.Manager.PutAsync($"/leagues/{game.LeagueId}/teams/{await TeamOfAsync(game, member)}/withdrawal", null)).EnsureSuccessStatusCode();
    }

    private static async Task<Guid> TeamOfAsync(Arranged game, Member member) =>
        (await game.Manager.GetFromJsonAsync<GetLeagueResponse>($"/leagues/{game.LeagueId}"))!
            .Teams.Single(t => t.PlayerIds.Contains(member.PlayerId)).Id;

    [Fact]
    public async Task A_Substitute_is_pushed_both_naming_nobody_and_the_later_takes_the_place_of_the_first()
    {
        var push = new PushService();
        await using var factory = new Factory { Push = push };
        var game = await GameAsync(factory);
        var vic = game.Members[1];
        var sam = await MemberAsync(factory, game.Manager, game.ClubId, "Sam");
        var device = await TurnOnAsync(sam.Client);

        await NameAsync(game.GameId, vic, vic, sam);
        await UntilAsync(() => Task.FromResult(push.Pushes.Count == 1));
        await TakeOutAsync(game.GameId, vic, vic);
        await UntilAsync(() => Task.FromResult(push.Pushes.Count == 2));
        await factory.DisposeAsync();

        var pushes = push.Pushes.ToArray();
        Assert.Equal(["You've been picked as a sub", NotNeededTitle], pushes.Select(p => device.Read(p.Body).GetProperty("title").GetString()));
        Assert.Equal([$"/games/{game.GameId}", "/"], pushes.Select(p => device.Read(p.Body).GetProperty("path").GetString()));
        Assert.Equal(pushes[0].Topic, pushes[1].Topic);
        // Not the Game's own, which its Date's news has: neither takes the other's place on a phone that's off.
        Assert.NotEqual(game.GameId.ToString("N"), pushes[0].Topic);
        Assert.InRange(pushes[0].Topic!.Length, 1, 32);
    }
}
