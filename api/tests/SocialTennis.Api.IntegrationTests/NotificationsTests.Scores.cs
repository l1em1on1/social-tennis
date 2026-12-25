using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using SocialTennis.Api.Data;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>A League Game's Score entered, recorded or changed: who hears, what it says, and what stays in the app.</summary>
public partial class NotificationsTests
{
    private const string ScoredTitle = "Your game's score is in";

    private const string RescoredTitle = "Your game's score was changed";

    private static object ASet(int first, int second, int? firstTiebreak = null, int? secondTiebreak = null) =>
        new { first, second, firstTiebreak, secondTiebreak };

    private static async Task EnterAsync(Member player, Guid gameId, params object[] sets) =>
        (await player.Client.PostAsJsonAsync(
            $"/games/{gameId}/players/{player.PlayerId}/score", new { playedOn = Day(7, 1), sets })).EnsureSuccessStatusCode();

    /// <summary>Changes the Score from the version it's at now.</summary>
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
        // The same again changes nothing, and tells nobody.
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
}
