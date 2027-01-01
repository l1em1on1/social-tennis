using System.Net;
using System.Net.Http.Json;
using Microsoft.Extensions.DependencyInjection;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Leagues.Contracts;
using SocialTennis.Api.Features.Notifications.Contracts;
using SocialTennis.Api.Jobs;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.IntegrationTests;

public partial class NotificationsTests
{
    private static async Task<int> UnreadAsync(Member member) =>
        (await member.Client.GetFromJsonAsync<GetUnreadNotificationCountResponse>("/notifications/unread-count"))!.Unread;

    private static Task<HttpResponseMessage> MarkReadAsync(Member member, DateTimeOffset? through) =>
        member.Client.PutAsJsonAsync("/notifications/read", new { through });

    private static async Task AgreeAsync(Member player, Guid gameId, int day) =>
        Assert.Equal(HttpStatusCode.NoContent, (await ArrangeAsync(player, gameId, Day(7, day))).StatusCode);

    [Fact]
    public async Task An_agreed_date_is_kept_for_the_other_player_alone_until_they_read_it()
    {
        await using var factory = new Factory();
        var game = await GameAsync(factory);
        var (una, vic) = (game.Members[0], game.Members[1]);

        await AgreeAsync(una, game.GameId, 20);

        var kept = Assert.Single((await InboxAsync(vic.Client, i => i.Notifications.Count == 1)).Notifications);
        Assert.Equal(Title(7, 20, "18:30"), kept.Title);
        Assert.Contains("Una set the date for your game.", kept.Lines);
        Assert.Equal(new NotificationSummaryLink("See the game", $"/games/{game.GameId}"), kept.Link);
        Assert.False(kept.Read);
        Assert.Equal((0, 1), (await UnreadAsync(una), await UnreadAsync(vic)));

        // Una marking hers read leaves Vic's as it was.
        Assert.Equal(HttpStatusCode.NoContent, (await MarkReadAsync(una, kept.SentAt)).StatusCode);
        Assert.Equal(1, await UnreadAsync(vic));

        Assert.Equal(HttpStatusCode.NoContent, (await MarkReadAsync(vic, kept.SentAt)).StatusCode);
        Assert.Equal(0, await UnreadAsync(vic));
        Assert.True(Assert.Single((await InboxAsync(vic.Client, _ => true)).Notifications).Read);
    }

    [Fact]
    public async Task A_date_moved_replaces_the_one_before_and_is_unread_again()
    {
        await using var factory = new Factory();
        var game = await GameAsync(factory);
        var (una, vic) = (game.Members[0], game.Members[1]);
        await AgreeAsync(una, game.GameId, 20);
        var first = Assert.Single((await InboxAsync(vic.Client, i => i.Notifications.Count == 1)).Notifications);
        (await MarkReadAsync(vic, first.SentAt)).EnsureSuccessStatusCode();

        factory.Clock.Now = factory.Clock.Now.AddHours(1);
        await AgreeAsync(una, game.GameId, 21);

        var moved = Assert.Single((await InboxAsync(vic.Client, i => i.Notifications.Any(n => !n.Read))).Notifications);
        Assert.Equal(Title(7, 21, "18:30"), moved.Title);
        Assert.Equal(first.SentAt.AddHours(1), moved.SentAt);

        // Marking what was on screen before it came leaves it unread.
        (await MarkReadAsync(vic, first.SentAt)).EnsureSuccessStatusCode();
        Assert.Equal(1, await UnreadAsync(vic));
    }

    [Fact]
    public async Task A_date_the_other_player_moves_leaves_the_old_one_in_nobodys_list()
    {
        await using var factory = new Factory();
        var game = await GameAsync(factory);
        var (una, vic) = (game.Members[0], game.Members[1]);
        await AgreeAsync(una, game.GameId, 20);
        await InboxAsync(vic.Client, i => i.Notifications.Count == 1);

        await AgreeAsync(vic, game.GameId, 21);

        Assert.Empty((await InboxAsync(vic.Client, _ => true)).Notifications);
        var told = Assert.Single((await InboxAsync(una.Client, i => i.Notifications.Count == 1)).Notifications);
        Assert.Equal(Title(7, 21, "18:30"), told.Title);

        // The Court alone leaves it; clearing the Date takes it back, and says so.
        (await ArrangeAsync(vic, game.GameId, Day(7, 21), court: "2")).EnsureSuccessStatusCode();
        Assert.Single((await InboxAsync(una.Client, _ => true)).Notifications);
        (await ArrangeAsync(vic, game.GameId, null)).EnsureSuccessStatusCode();
        var cleared = Assert.Single(
            (await InboxAsync(una.Client, i => i.Notifications is [var only] && only.Title != told.Title)).Notifications);
        Assert.Equal(ClearedTitle(7, 21, "18:30"), cleared.Title);
        Assert.False(cleared.Read);
        Assert.Empty((await InboxAsync(vic.Client, _ => true)).Notifications);
    }

    [Fact]
    public async Task A_date_moved_or_cleared_before_its_news_is_sent_says_nothing()
    {
        await using var factory = new Factory();
        var game = await GameAsync(factory);
        var (una, vic) = (game.Members[0], game.Members[1]);
        await AgreeAsync(una, game.GameId, 20);
        var agreed = new GameDateAgreed(game.GameId, una.PlayerId, new DateOnly(Year, 7, 20), new TimeOnly(18, 30), null);
        var cleared = new GameDateCleared(game.GameId, vic.PlayerId, new DateOnly(Year, 7, 21), new TimeOnly(18, 30));

        async Task<NotificationMessage?> ComposeAsync(Notification queued)
        {
            await using var scope = factory.Services.CreateAsyncScope();
            var composer = scope.ServiceProvider.GetServices<INotificationComposer>().Single(c => c.Kind == queued.GetType());
            return await composer.ComposeAsync(queued, CancellationToken.None);
        }

        Assert.NotNull(await ComposeAsync(agreed));
        await AgreeAsync(vic, game.GameId, 21);
        Assert.Null(await ComposeAsync(agreed));
        (await ArrangeAsync(vic, game.GameId, null)).EnsureSuccessStatusCode();
        Assert.Null(await ComposeAsync(agreed));

        // Nor does one cleared, once there's a Date again.
        Assert.NotNull(await ComposeAsync(cleared));
        await AgreeAsync(una, game.GameId, 22);
        Assert.Null(await ComposeAsync(cleared));
    }

    [Fact]
    public async Task Moving_a_Team_takes_back_the_dates_of_the_Games_it_drops_and_no_others()
    {
        await using var factory = new Factory();
        var clubId = await factory.NewClubAsync();
        var manager = await factory.CreateManagerClientAsync(clubId);
        var leagueId = await ClubArrangements.CreateLeagueAsync(manager, clubId, ClubArrangements.ALeague(
            "SinglesMixed", name: "Moves", startDate: Day(7, 1), endDate: Day(9, 30)));
        var members = new List<Member>();
        foreach (var name in (string[])["Ann", "Bob", "Cat", "Dan", "Eve"])
        {
            var member = await MemberAsync(factory, manager, clubId, name);
            (await manager.PutAsync($"/leagues/{leagueId}/participants/{member.PlayerId}", null)).EnsureSuccessStatusCode();
            members.Add(member);
        }
        var (ann, bob, cat) = (members[0], members[1], members[2]);
        var teams = (await manager.GetFromJsonAsync<GetLeagueResponse>($"/leagues/{leagueId}"))!.Teams;
        Guid[] ladder = [.. members.Select(m => teams.Single(t => t.PlayerIds.Contains(m.PlayerId)).Id)];
        int[] divisions = [3, 2];
        (await manager.PostAsJsonAsync(
            $"/leagues/{leagueId}/start",
            new { ladder, divisions, leftOut = Array.Empty<Guid>(), removed = Array.Empty<Guid>() })).EnsureSuccessStatusCode();

        // Ann sets her Game with Bob and her Game with Cat; then Cat's Team moves down.
        var games = (await ann.Client.GetFromJsonAsync<GetLeagueLadderResponse>($"/leagues/{leagueId}/ladder"))!.Divisions[0].Games;
        foreach (var game in games)
        {
            // The third, Bob v Cat, isn't Ann's to arrange, and is refused.
            await ArrangeAsync(ann, game.Id, Day(7, 20));
        }
        await InboxAsync(bob.Client, i => i.Notifications.Count == 1);
        await InboxAsync(cat.Client, i => i.Notifications.Count == 1);

        (await manager.PostAsJsonAsync($"/leagues/{leagueId}/moves", new { teamId = ladder[2], toDivision = 2 })).EnsureSuccessStatusCode();

        Assert.Empty((await InboxAsync(cat.Client, _ => true)).Notifications);
        Assert.Single((await InboxAsync(bob.Client, _ => true)).Notifications);
    }

    [Fact]
    public async Task An_invitation_taken_back_takes_its_notification_with_it()
    {
        await using var factory = new Factory();
        var social = await InvitationOnlySocialAsync(factory);
        var ann = await MemberAsync(factory, social.Manager, social.ClubId, "Ann");
        var invite = $"/socials/{social.SocialId}/invitations/{ann.PlayerId}";
        (await social.Manager.PutAsync(invite, null)).EnsureSuccessStatusCode();
        await InboxAsync(ann.Client, i => i.Notifications.Count == 1);

        (await social.Manager.DeleteAsync(invite)).EnsureSuccessStatusCode();

        Assert.Empty((await InboxAsync(ann.Client, _ => true)).Notifications);
    }

    [Fact]
    public async Task A_parent_and_child_invited_to_one_Social_are_two_notifications_newest_first()
    {
        await using var factory = new Factory();
        var social = await InvitationOnlySocialAsync(factory);
        var cat = await MemberAsync(factory, social.Manager, social.ClubId, "Cat");
        var dan = await MemberAsync(factory, social.Manager, social.ClubId, "Dan", holder: cat);

        (await social.Manager.PutAsync($"/socials/{social.SocialId}/invitations/{cat.PlayerId}", null)).EnsureSuccessStatusCode();
        await InboxAsync(cat.Client, i => i.Notifications.Count == 1);
        factory.Clock.Now = factory.Clock.Now.AddMinutes(1);
        (await social.Manager.PutAsync($"/socials/{social.SocialId}/invitations/{dan.PlayerId}", null)).EnsureSuccessStatusCode();

        var inbox = await InboxAsync(cat.Client, i => i.Notifications.Count == 2);
        Assert.Equal(["Dan is invited", "Cat is invited"], inbox.Notifications.Select(n => n.Lines[0][.."Dan is invited".Length]));
        Assert.Equal(2, inbox.Page.Total);
    }

    [Fact]
    public async Task A_date_moved_is_past_for_7_days_after_it_was_sent_or_until_theres_news_of_the_same_game()
    {
        await using var factory = new Factory();
        var game = await GameAsync(factory);
        var (una, vic) = (game.Members[0], game.Members[1]);
        await AgreeAsync(una, game.GameId, 20);
        var sent = Assert.Single((await InboxAsync(vic.Client, i => i.Notifications.Count == 1)).Notifications);
        await AgreeAsync(vic, game.GameId, 21);

        Assert.Equal(sent.Id, Assert.Single(await PastAsync(vic.Client)).Id);
        Assert.Equal(0, await UnreadAsync(vic));
        factory.Clock.Now = sent.SentAt + TimeSpan.FromDays(UserNotification.DaysShownPast);
        Assert.Single(await PastAsync(vic.Client));
        factory.Clock.Now += TimeSpan.FromMinutes(1);
        Assert.Empty(await PastAsync(vic.Client));

        await AgreeAsync(una, game.GameId, 22);
        var told = Assert.Single((await InboxAsync(vic.Client, i => i.Notifications.Count == 1)).Notifications);
        Assert.Equal((Title(7, 22, "18:30"), false), (told.Title, told.Read));
        Assert.Empty(await PastAsync(vic.Client));
    }

    [Fact]
    public async Task What_happened_in_a_Club_they_left_isnt_past_news_either()
    {
        await using var factory = new Factory();
        var game = await GameAsync(factory);
        var (una, vic) = (game.Members[0], game.Members[1]);
        await AgreeAsync(una, game.GameId, 20);
        await InboxAsync(vic.Client, i => i.Notifications.Count == 1);

        (await game.Manager.DeleteAsync($"/clubs/{game.ClubId}/members/{vic.PlayerId}")).EnsureSuccessStatusCode();

        Assert.Empty((await InboxAsync(vic.Client, _ => true)).Notifications);
        Assert.Empty(await PastAsync(vic.Client));
    }

    [Fact]
    public async Task Leaving_the_Club_hides_what_happened_there()
    {
        await using var factory = new Factory();
        var social = await InvitationOnlySocialAsync(factory);
        var ann = await MemberAsync(factory, social.Manager, social.ClubId, "Ann");
        (await social.Manager.PutAsync($"/socials/{social.SocialId}/invitations/{ann.PlayerId}", null)).EnsureSuccessStatusCode();
        await InboxAsync(ann.Client, i => i.Notifications.Count == 1);

        (await social.Manager.DeleteAsync($"/clubs/{social.ClubId}/members/{ann.PlayerId}")).EnsureSuccessStatusCode();

        Assert.Empty((await InboxAsync(ann.Client, _ => true)).Notifications);
        Assert.Equal(0, await UnreadAsync(ann));
    }

    [Fact]
    public async Task A_child_leaving_the_Club_takes_their_invitation_and_leaves_their_parents()
    {
        await using var factory = new Factory();
        var social = await InvitationOnlySocialAsync(factory);
        var cat = await MemberAsync(factory, social.Manager, social.ClubId, "Cat");
        var dan = await MemberAsync(factory, social.Manager, social.ClubId, "Dan", holder: cat);
        foreach (var player in (Member[])[cat, dan])
        {
            (await social.Manager.PutAsync($"/socials/{social.SocialId}/invitations/{player.PlayerId}", null)).EnsureSuccessStatusCode();
        }
        await InboxAsync(cat.Client, i => i.Notifications.Count == 2);

        (await social.Manager.DeleteAsync($"/clubs/{social.ClubId}/members/{dan.PlayerId}")).EnsureSuccessStatusCode();

        var left = Assert.Single((await InboxAsync(cat.Client, _ => true)).Notifications);
        Assert.StartsWith("Cat is invited", left.Lines[0], StringComparison.Ordinal);
    }

    [Fact]
    public async Task An_ended_Socials_invitation_is_no_longer_shown()
    {
        await using var factory = new Factory();
        var social = await InvitationOnlySocialAsync(factory);
        var ann = await MemberAsync(factory, social.Manager, social.ClubId, "Ann");
        (await social.Manager.PutAsync($"/socials/{social.SocialId}/invitations/{ann.PlayerId}", null)).EnsureSuccessStatusCode();
        await InboxAsync(ann.Client, i => i.Notifications.Count == 1);

        (await social.Manager.PostAsync($"/socials/{social.SocialId}/end", null)).EnsureSuccessStatusCode();

        Assert.Empty((await InboxAsync(ann.Client, _ => true)).Notifications);
        Assert.Equal(0, await UnreadAsync(ann));
    }

    [Fact]
    public async Task A_Game_marked_not_played_isnt_shown_unless_it_is_played_after_all()
    {
        await using var factory = new Factory();
        var game = await GameAsync(factory);
        var vic = game.Members[1];
        await AgreeAsync(game.Members[0], game.GameId, 20);
        await InboxAsync(vic.Client, i => i.Notifications.Count == 1);

        (await game.Manager.PutAsync($"/games/{game.GameId}/not-played", null)).EnsureSuccessStatusCode();
        Assert.Empty((await InboxAsync(vic.Client, _ => true)).Notifications);

        (await game.Manager.DeleteAsync($"/games/{game.GameId}/not-played")).EnsureSuccessStatusCode();
        Assert.Single((await InboxAsync(vic.Client, _ => true)).Notifications);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task A_Game_whose_other_Side_withdraws_isnt_shown_unless_it_was_played(bool played)
    {
        await using var factory = new Factory();
        var game = await GameAsync(factory);
        var (una, vic) = (game.Members[0], game.Members[1]);
        await AgreeAsync(una, game.GameId, 11);
        await InboxAsync(vic.Client, i => i.Notifications.Count == 1);
        if (played)
        {
            var set = new { first = 6, second = 4 };
            (await una.Client.PostAsJsonAsync(
                $"/games/{game.GameId}/players/{una.PlayerId}/score", new { playedOn = Day(7, 11), sets = new[] { set, set } })).EnsureSuccessStatusCode();
        }

        var teams = (await game.Manager.GetFromJsonAsync<GetLeagueResponse>($"/leagues/{game.LeagueId}"))!.Teams;
        var unas = teams.Single(t => t.PlayerIds.Contains(una.PlayerId)).Id;
        (await game.Manager.PutAsync($"/leagues/{game.LeagueId}/teams/{unas}/withdrawal", null)).EnsureSuccessStatusCode();

        Assert.Equal(played ? 1 : 0, (await InboxAsync(vic.Client, _ => true)).Notifications.Count);
        Assert.Equal(played ? 1 : 0, await UnreadAsync(vic));
    }

    [Fact]
    public async Task Only_whoever_plays_the_Game_now_sees_its_date()
    {
        await using var factory = new Factory();
        var game = await GameAsync(factory);
        var (una, vic) = (game.Members[0], game.Members[1]);
        var sam = await MemberAsync(factory, game.Manager, game.ClubId, "Sam");
        var standIn = $"/games/{game.GameId}/players/{vic.PlayerId}/substitutes/{vic.PlayerId}";
        await AgreeAsync(una, game.GameId, 20);
        await InboxAsync(vic.Client, i => i.Notifications.Count == 1);

        // Sam stands in for Vic, who no longer plays; Sam hears of the next date.
        (await vic.Client.PutAsJsonAsync(standIn, new { substituteId = sam.PlayerId })).EnsureSuccessStatusCode();
        Assert.Empty((await InboxAsync(vic.Client, _ => true)).Notifications);
        await InboxAsync(sam.Client, i => i.Notifications is [var only] && only.Title == $"{NamedTitle}: {When(7, 20, "18:30")}");
        await AgreeAsync(una, game.GameId, 21);
        await InboxAsync(sam.Client, i => i.Notifications is [var only] && only.Title == Title(7, 21, "18:30"));

        // Vic plays after all, which is all Sam sees.
        (await vic.Client.DeleteAsync(standIn)).EnsureSuccessStatusCode();
        await InboxAsync(sam.Client, i => i.Notifications is [var only] && only.Title == NotNeededTitle);
    }

    [Fact]
    public async Task Notifications_go_30_days_after_they_were_sent()
    {
        await using var factory = new Factory();
        var game = await GameAsync(factory);
        var vic = game.Members[1];
        await AgreeAsync(game.Members[0], game.GameId, 20);
        var sent = Assert.Single((await InboxAsync(vic.Client, i => i.Notifications.Count == 1)).Notifications).SentAt;

        // Asked of the job, not the app: Vic's session has ended by then.
        async Task<int> KeptAfterAsync(TimeSpan age)
        {
            factory.Clock.Now = sent + age;
            Assert.Equal(JobRunner.Succeeded, await JobRunner.RunAsync(factory.Services, "purge-inactive-accounts", CancellationToken.None));
            return await factory.KeptNotificationsAsync(vic.UserId);
        }

        Assert.Equal(1, await KeptAfterAsync(TimeSpan.FromDays(UserNotification.DaysKept)));
        Assert.Equal(0, await KeptAfterAsync(TimeSpan.FromDays(UserNotification.DaysKept) + TimeSpan.FromMinutes(1)));
    }

    [Fact]
    public async Task Deleting_the_account_deletes_its_notifications()
    {
        await using var factory = new Factory();
        var game = await GameAsync(factory);
        var vic = game.Members[1];
        await AgreeAsync(game.Members[0], game.GameId, 20);
        await InboxAsync(vic.Client, i => i.Notifications.Count == 1);

        var admin = await factory.AdminClientAsync();
        (await admin.DeleteAsync($"/users/{vic.UserId}")).EnsureSuccessStatusCode();

        Assert.Equal(0, await factory.KeptNotificationsAsync(vic.UserId));
    }

    [Fact]
    public async Task Marking_read_without_saying_through_when_is_refused()
    {
        await using var factory = new Factory();
        using var client = await factory.CreateSignedInClientAsync();
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PutAsJsonAsync("/notifications/read", new { })).StatusCode);
    }
}
