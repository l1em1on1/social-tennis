using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using SocialTennis.Api.Data;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.IntegrationTests;

public partial class NotificationsTests
{
    private const string ScoredTitle = "Your game's score is in";

    private const string RescoredTitle = "Your game's score was changed";

    private static object ASet(int first, int second, int? firstTiebreak = null, int? secondTiebreak = null) =>
        new { first, second, firstTiebreak, secondTiebreak };

    private static async Task EnterAsync(Member player, Guid gameId, params object[] sets) =>
        (await player.Client.PostAsJsonAsync(
            $"/games/{gameId}/players/{player.PlayerId}/score", new { playedOn = Day(7, 1), sets })).EnsureSuccessStatusCode();

    private static async Task CorrectAsync(Member player, Guid gameId, params object[] sets)
    {
        var version = (await GameOfAsync(player, gameId)).Score!.Version;
        (await player.Client.PutAsJsonAsync(
            $"/games/{gameId}/players/{player.PlayerId}/score", new { playedOn = Day(7, 1), sets, version })).EnsureSuccessStatusCode();
    }

    [Fact]
    public async Task A_score_tells_the_others_who_played_under_the_bell_only_and_so_does_changing_it()
    {
        var (inbox, push) = (new RecordingChannel(), new RecordingChannel(DeliveryChannel.Push));
        await using var factory = new Factory(true, inbox, push);
        var game = await GameAsync(factory, doubles: true);
        // Cat and Dan are one User's.
        var (ann, bob, cat) = (game.Members[0], game.Members[1], game.Members[2]);

        await EnterAsync(ann, game.GameId, ASet(4, 6), ASet(6, 5, 7, 3), ASet(7, 10));
        await inbox.WaitForAsync(1);
        await CorrectAsync(cat, game.GameId, ASet(6, 4), ASet(6, 5, 7, 3));
        await inbox.WaitForAsync(2);
        await CorrectAsync(cat, game.GameId, ASet(6, 4), ASet(6, 5, 7, 3));
        var version = (await GameOfAsync(ann, game.GameId)).Score!.Version;
        (await game.Manager.PutAsJsonAsync(
            $"/games/{game.GameId}/score/override",
            new { playedOn = Day(7, 1), sets = new[] { ASet(6, 4), ASet(1, 0) }, retirementWinner = 2, version })).EnsureSuccessStatusCode();
        // Partners who joined at once are in no order a test can know.
        var sides = (await GameOfAsync(ann, game.GameId)).Sides.Select(side => string.Join(" & ", side.Players.Select(p => p.Name))).ToList();
        await factory.DisposeAsync();

        Assert.Empty(push.Deliveries);
        Assert.Equal([ScoredTitle, RescoredTitle, RescoredTitle], inbox.Deliveries.Select(d => d.Message.Title));
        Assert.Equal([Users(bob, cat), Users(ann, bob), Users(ann, bob, cat)], inbox.Deliveries.Select(d => UsersOf(d.Recipients)));
        var (entered, corrected, overridden) =
            (inbox.Deliveries.First().Message, inbox.Deliveries.ElementAt(1).Message, inbox.Deliveries.Last().Message);
        Assert.Equal(
            [
                "Ann entered the score.",
                $"{sides[0]} v {sides[1]}",
                $"{sides[1]} won 6–4 5–6(3) [10–7]",
                $"Played {When(7, 1)}",
                "Not right? Anyone who played can change it until the stage closes.",
            ],
            entered.Lines.Take(5));
        Assert.StartsWith("Summer Ladder, ", entered.Lines[5], StringComparison.Ordinal);
        Assert.Equal(new NotificationLink("See the game", $"/games/{game.GameId}"), entered.Link);
        Assert.Equal(["Cat changed the score.", $"{sides[0]} won 6–4 6–5(3)"], [corrected.Lines[0], corrected.Lines[2]]);
        Assert.Equal(["A manager changed the score.", $"{sides[1]} won 4–6 0–1 (retired)"], [overridden.Lines[0], overridden.Lines[2]]);
    }

    [Fact]
    public async Task A_Substitute_who_played_hears_of_the_score_and_the_one_they_stood_in_for_doesnt()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel);
        var game = await GameAsync(factory);
        var (una, vic) = (game.Members[0], game.Members[1]);
        var sam = await MemberAsync(factory, game.Manager, game.ClubId, "Sam");
        await NameAsync(game.GameId, vic, vic, sam);
        await channel.WaitForAsync(1);

        (await game.Manager.PostAsJsonAsync(
            $"/games/{game.GameId}/score/record", new { playedOn = Day(7, 1), sets = new[] { ASet(6, 4), ASet(6, 4) } })).EnsureSuccessStatusCode();
        await factory.DisposeAsync();

        var (message, told) = channel.Deliveries.Last();
        Assert.Equal(Users(una, sam), UsersOf(told));
        Assert.Equal((ScoredTitle, "A manager entered the score."), (message.Title, message.Lines[0]));
    }

    [Fact]
    public async Task In_the_app_the_score_replaces_the_games_date_and_changing_it_takes_back_the_old_one()
    {
        await using var factory = new Factory();
        var game = await GameAsync(factory);
        var (una, vic) = (game.Members[0], game.Members[1]);
        await AgreeAsync(una, game.GameId, 1);
        await InboxAsync(vic.Client, i => i.Notifications.Count == 1);

        await EnterAsync(una, game.GameId, ASet(6, 4), ASet(6, 4));
        await InboxAsync(vic.Client, i => i.Notifications is [{ Read: false } only] && only.Title == ScoredTitle);

        await CorrectAsync(vic, game.GameId, ASet(4, 6), ASet(4, 6));
        await InboxAsync(una.Client, i => i.Notifications is [var only] && only.Title == RescoredTitle);
        Assert.Empty((await InboxAsync(vic.Client, _ => true)).Notifications);
    }

    [Fact]
    public async Task A_score_changed_again_before_its_news_is_sent_says_nothing()
    {
        await using var factory = new Factory();
        var game = await GameAsync(factory);
        var (una, vic) = (game.Members[0], game.Members[1]);
        await EnterAsync(una, game.GameId, ASet(6, 4), ASet(6, 4));
        var entered = new GameScored(game.GameId, (await GameOfAsync(una, game.GameId)).Score!.Version, una.PlayerId, Changed: false);

        async Task<NotificationMessage?> ComposeAsync()
        {
            await using var scope = factory.Services.CreateAsyncScope();
            var composer = scope.ServiceProvider.GetServices<INotificationComposer>().Single(c => c.Kind == typeof(GameScored));
            return await composer.ComposeAsync(entered, CancellationToken.None);
        }

        Assert.NotNull(await ComposeAsync());
        await CorrectAsync(vic, game.GameId, ASet(4, 6), ASet(4, 6));
        Assert.Null(await ComposeAsync());
    }

    [Fact]
    public async Task Once_the_stage_has_closed_a_changed_score_says_to_ask_a_manager()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel);
        var game = await GameAsync(factory);
        var una = game.Members[0];
        await EnterAsync(una, game.GameId, ASet(6, 4), ASet(6, 4));
        await channel.WaitForAsync(1);
        await using (var scope = factory.Services.CreateAsyncScope())
        {
            await scope.ServiceProvider.GetRequiredService<TennisDbContext>().Stages
                .Where(s => s.LeagueId == game.LeagueId)
                .ExecuteUpdateAsync(set => set.SetProperty(s => s.ClosedAt, factory.Clock.Now));
        }

        var version = (await GameOfAsync(una, game.GameId)).Score!.Version;
        (await game.Manager.PutAsJsonAsync(
            $"/games/{game.GameId}/score/override", new { playedOn = Day(7, 1), sets = new[] { ASet(4, 6), ASet(4, 6) }, version }))
            .EnsureSuccessStatusCode();
        await factory.DisposeAsync();

        Assert.Equal("Not right? Ask a league manager to change it.", channel.Deliveries.Last().Message.Lines[4]);
    }

    private static async Task AskToConfirmAsync(HttpClient manager, Guid leagueId) =>
        (await manager.PutAsJsonAsync($"/leagues/{leagueId}/confirm-scores", new { confirm = true })).EnsureSuccessStatusCode();

    [Fact]
    public async Task In_a_league_that_asks_the_other_side_hears_to_confirm_under_the_bell_only_and_the_enterers_partner_doesnt()
    {
        var (channel, push) = (new RecordingChannel(), new RecordingChannel(DeliveryChannel.Push));
        await using var factory = new Factory(true, channel, push);
        var game = await GameAsync(factory, doubles: true);
        await AskToConfirmAsync(game.Manager, game.LeagueId);
        var (ann, bob, cat) = (game.Members[0], game.Members[1], game.Members[2]);

        await EnterAsync(ann, game.GameId, ASet(6, 4), ASet(6, 4));
        await channel.WaitForAsync(2);
        await factory.DisposeAsync();

        Assert.Empty(push.Deliveries);
        string AskOf(Member member) => channel.Deliveries.Single(d => UsersOf(d.Recipients).SequenceEqual(Users(member))).Message.Lines[4];
        Assert.StartsWith("Is it right? Confirm it, or say what you have, by ", AskOf(cat), StringComparison.Ordinal);
        Assert.Equal("Not right? Anyone who played can change it until the stage closes.", AskOf(bob));
    }

    [Fact]
    public async Task Someone_with_a_Player_on_each_side_is_asked_to_confirm_last_so_the_bell_keeps_the_asking()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel);
        var game = await GameAsync(factory, doubles: true);
        await AskToConfirmAsync(game.Manager, game.LeagueId);
        var (ann, bob, cat) = (game.Members[0], game.Members[1], game.Members[2]);
        await using (var scope = factory.Services.CreateAsyncScope())
        {
            await scope.ServiceProvider.GetRequiredService<TennisDbContext>().Players
                .Where(p => p.Id == bob.PlayerId)
                .ExecuteUpdateAsync(set => set.SetProperty(p => p.UserId, cat.UserId));
        }

        await EnterAsync(ann, game.GameId, ASet(6, 4), ASet(6, 4));
        await channel.WaitForAsync(2);
        await factory.DisposeAsync();

        Assert.All(channel.Deliveries, delivery => Assert.Equal(Users(cat), UsersOf(delivery.Recipients)));
        Assert.Equal("Can you confirm your game's score?", channel.Deliveries.Last().Message.Title);
    }

    [Fact]
    public async Task A_queried_score_is_pushed_to_the_side_that_entered_it_without_the_note()
    {
        var push = new RecordingChannel(DeliveryChannel.Push);
        await using var factory = new Factory(true, push);
        var game = await GameAsync(factory);
        await AskToConfirmAsync(game.Manager, game.LeagueId);
        var (una, vic) = (game.Members[0], game.Members[1]);
        await EnterAsync(una, game.GameId, ASet(6, 4), ASet(6, 4));
        var version = (await GameOfAsync(vic, game.GameId)).Score!.Confirmation!.Version;

        (await vic.Client.PutAsJsonAsync(
            $"/games/{game.GameId}/players/{vic.PlayerId}/score/query",
            new { playedOn = Day(7, 1), sets = new[] { ASet(4, 6), ASet(4, 6) }, note = "Other way round", version })).EnsureSuccessStatusCode();
        await push.WaitForAsync(1);
        await factory.DisposeAsync();

        var (message, told) = Assert.Single(push.Deliveries);
        Assert.Equal(Users(una), UsersOf(told));
        Assert.Equal("Your game's score has been queried", message.Title);
        Assert.Equal(
            ["Vic has a different score.", "Una v Vic", "Vic won 6–4 6–4"], message.Lines.Take(3));
        // It would outlive the account of whoever wrote it.
        Assert.DoesNotContain(message.Lines, line => line.Contains("Other way round", StringComparison.Ordinal));
    }

    [Fact]
    public async Task In_the_app_querying_a_score_takes_back_the_asking_and_tells_the_side_that_entered_it()
    {
        await using var factory = new Factory();
        var game = await GameAsync(factory);
        await AskToConfirmAsync(game.Manager, game.LeagueId);
        var (una, vic) = (game.Members[0], game.Members[1]);
        await EnterAsync(una, game.GameId, ASet(6, 4), ASet(6, 4));
        await InboxAsync(vic.Client, i => i.Notifications is [var only] && only.Title == "Can you confirm your game's score?");
        var version = (await GameOfAsync(vic, game.GameId)).Score!.Confirmation!.Version;

        (await vic.Client.PutAsJsonAsync(
            $"/games/{game.GameId}/players/{vic.PlayerId}/score/query",
            new { playedOn = Day(7, 1), sets = new[] { ASet(4, 6), ASet(4, 6) }, version })).EnsureSuccessStatusCode();

        Assert.Empty((await InboxAsync(vic.Client, _ => true)).Notifications);
        await InboxAsync(una.Client, i => i.Notifications is [var only] && only.Title == "Your game's score has been queried");
    }

    [Fact]
    public async Task In_the_app_confirming_a_score_takes_back_the_asking()
    {
        await using var factory = new Factory();
        var game = await GameAsync(factory);
        await AskToConfirmAsync(game.Manager, game.LeagueId);
        var (una, vic) = (game.Members[0], game.Members[1]);
        await EnterAsync(una, game.GameId, ASet(6, 4), ASet(6, 4));
        await InboxAsync(vic.Client, i => i.Notifications is [var only] && only.Title == "Can you confirm your game's score?");
        var version = (await GameOfAsync(vic, game.GameId)).Score!.Confirmation!.Version;

        (await vic.Client.PutAsJsonAsync($"/games/{game.GameId}/players/{vic.PlayerId}/score/confirmed", new { version })).EnsureSuccessStatusCode();

        Assert.Empty((await InboxAsync(vic.Client, _ => true)).Notifications);
    }

    [Fact]
    public async Task In_the_app_closing_the_stage_takes_back_the_asking()
    {
        await using var factory = new Factory();
        var game = await GameAsync(factory);
        await AskToConfirmAsync(game.Manager, game.LeagueId);
        var (una, vic) = (game.Members[0], game.Members[1]);
        await EnterAsync(una, game.GameId, ASet(6, 4), ASet(6, 4));
        await InboxAsync(vic.Client, i => i.Notifications is [var only] && only.Title == "Can you confirm your game's score?");

        await CloseAsync(game, 1);

        Assert.DoesNotContain((await InboxAsync(vic.Client, _ => true)).Notifications, n => n.Title == "Can you confirm your game's score?");
    }

    [Fact]
    public async Task A_score_confirmed_before_the_asking_is_sent_asks_nobody()
    {
        await using var factory = new Factory();
        var game = await GameAsync(factory);
        await AskToConfirmAsync(game.Manager, game.LeagueId);
        var (una, vic) = (game.Members[0], game.Members[1]);
        await EnterAsync(una, game.GameId, ASet(6, 4), ASet(6, 4));
        var score = (await GameOfAsync(vic, game.GameId)).Score!;
        var asked = new ScoreToConfirm(game.GameId, score.Version, una.PlayerId, Changed: false, score.Confirmation!.AnswerBy);

        async Task<NotificationMessage?> ComposeAsync()
        {
            await using var scope = factory.Services.CreateAsyncScope();
            var composer = scope.ServiceProvider.GetServices<INotificationComposer>().Single(c => c.Kind == typeof(ScoreToConfirm));
            return await composer.ComposeAsync(asked, CancellationToken.None);
        }

        Assert.NotNull(await ComposeAsync());
        (await vic.Client.PutAsJsonAsync(
            $"/games/{game.GameId}/players/{vic.PlayerId}/score/confirmed", new { version = score.Confirmation.Version })).EnsureSuccessStatusCode();
        Assert.Null(await ComposeAsync());
    }
}
