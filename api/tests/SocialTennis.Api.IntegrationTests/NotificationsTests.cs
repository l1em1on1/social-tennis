using System.Collections.Concurrent;
using System.Net;
using System.Net.Http.Json;
using System.Text;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Logging;
using SocialTennis.Api.Features.Auth.Contracts;
using SocialTennis.Api.Features.Clubs.Contracts;
using SocialTennis.Api.Features.Games.Contracts;
using SocialTennis.Api.Features.Leagues.Contracts;
using SocialTennis.Api.Features.Notifications.Contracts;
using SocialTennis.Api.Features.Players.Contracts;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// Notifications (#22, ADR-0040), through their one event so far: a Game's Date agreed. Who hears of it, the two
/// switches, the email with its calendar file, and a failure that leaves the action as it was.
/// </summary>
/// <remarks>
/// Each test has a host of its own and stops it before it looks at what was delivered: delivery happens after the
/// request has answered, and stopping delivers whatever is still queued, so by then everything raised has gone.
/// Most tests replace the channels with <see cref="RecordingChannel"/>, through DI alone: swapping the channel touches
/// nothing but the dispatch layer's registrations. The clock is <see cref="ClockedTestFactory"/>'s, in July.
/// </remarks>
public class NotificationsTests
{
    private static readonly int Year = ClockedTestFactory.Start.Year;

    private static string Day(int month, int day) => $"{Year}-{month:D2}-{day:D2}";

    /// <summary>A channel that records what it's given, in place of email.</summary>
    private sealed class RecordingChannel : INotificationChannel
    {
        public ConcurrentQueue<(Notification Notification, IReadOnlyList<NotificationRecipient> Recipients)> Deliveries { get; } = new();

        public Task DeliverAsync(Notification notification, IReadOnlyList<NotificationRecipient> recipients, CancellationToken cancellationToken)
        {
            Deliveries.Enqueue((notification, recipients));
            return Task.CompletedTask;
        }

        /// <summary>Waits until it has this many, for a test that changes what decides the next one.</summary>
        public async Task WaitForAsync(int count)
        {
            var until = DateTimeOffset.UtcNow.AddSeconds(30);
            while (Deliveries.Count < count)
            {
                Assert.True(DateTimeOffset.UtcNow < until, $"Only {Deliveries.Count} of {count} delivered.");
                await Task.Delay(TimeSpan.FromMilliseconds(20));
            }
        }
    }

    /// <summary>A channel whose provider is down: every delivery throws.</summary>
    private sealed class FailingChannel : INotificationChannel
    {
        public Task DeliverAsync(Notification notification, IReadOnlyList<NotificationRecipient> recipients, CancellationToken cancellationToken) =>
            throw new InvalidOperationException("The provider is down.");
    }

    /// <summary>Every error logged, as category and message.</summary>
    private sealed class ErrorLog : ILoggerProvider
    {
        public ConcurrentQueue<string> Errors { get; } = new();

        public ILogger CreateLogger(string categoryName) => new Logger(this, categoryName);

        public void Dispose()
        {
        }

        private sealed class Logger(ErrorLog log, string category) : ILogger
        {
            public IDisposable? BeginScope<TState>(TState state)
                where TState : notnull => null;

            public bool IsEnabled(LogLevel logLevel) => logLevel >= LogLevel.Error;

            public void Log<TState>(
                LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter)
            {
                if (IsEnabled(logLevel))
                {
                    log.Errors.Enqueue($"{category}: {formatter(state, exception)}");
                }
            }
        }
    }

    /// <summary>The test app with notifications on (unless <paramref name="enabled"/> says not), and these channels in place of email, if any.</summary>
    private sealed class Factory(bool enabled = true, params INotificationChannel[] channels) : ClockedTestFactory
    {
        public ErrorLog Log { get; } = new();

        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            base.ConfigureWebHost(builder);
            builder.UseSetting("Notifications:Enabled", enabled ? "true" : "false");
            builder.ConfigureLogging(logging => logging.AddProvider(Log));
            if (channels.Length > 0)
            {
                builder.ConfigureServices(services =>
                {
                    services.RemoveAll<INotificationChannel>();
                    foreach (var channel in channels)
                    {
                        services.AddSingleton(channel);
                    }
                });
            }
        }
    }

    private sealed record Member(HttpClient Client, Guid PlayerId, Guid UserId, string Email);

    private sealed record Arranged(HttpClient Manager, Guid LeagueId, Guid GameId, IReadOnlyList<Member> Members);

    /// <summary>A Player for this User (a fresh one unless given), in the Club.</summary>
    private static async Task<Member> MemberAsync(Factory factory, HttpClient manager, Guid clubId, string name, Member? holder = null)
    {
        var email = holder?.Email ?? $"{name.ToLowerInvariant()}-{Guid.NewGuid():N}@example.test";
        var client = holder?.Client ?? await factory.CreateSignedInClientAsync(email);
        var created = await client.PostAsJsonAsync("/players", new { name });
        created.EnsureSuccessStatusCode();
        var playerId = (await created.Content.ReadFromJsonAsync<CreatePlayerResponse>())!.Id;
        (await factory.AskToJoinAsync(client, clubId, playerId)).EnsureSuccessStatusCode();
        // A User in the Club already has a second Player let in at once, with nothing to approve.
        if (holder is null)
        {
            (await manager.PutAsync($"/clubs/{clubId}/members/{playerId}/approval", null)).EnsureSuccessStatusCode();
        }

        var me = (await client.GetFromJsonAsync<GetCurrentUserResponse>("/auth/me"))!;
        return new Member(client, playerId, me.UserId, email);
    }

    /// <summary>
    /// A started League of one Game, its Players in Side order: Una v Vic in singles, or with <paramref name="doubles"/>
    /// Ann &amp; Bob v Cat &amp; Dan, Cat and Dan held by one User (a parent and a child).
    /// </summary>
    private static async Task<Arranged> GameAsync(Factory factory, bool doubles = false)
    {
        var admin = await factory.AdminClientAsync();
        var created = await admin.PostAsJsonAsync("/clubs", new { name = $"Notify Club {Guid.NewGuid():N}" });
        created.EnsureSuccessStatusCode();
        var clubId = (await created.Content.ReadFromJsonAsync<CreateClubResponse>())!.Id;
        var manager = await factory.CreateManagerClientAsync(clubId);

        var league = await manager.PostAsJsonAsync($"/clubs/{clubId}/leagues", new
        {
            name = "Summer Ladder",
            type = doubles ? "DoublesMix" : "SinglesMixed",
            structure = "Divisional",
            startDate = Day(7, 1),
            endDate = Day(9, 30),
            stageLength = new { count = 1, unit = "Months" },
            stageRoll = "Manual",
            scoreFormat = new { gamesPerSet = 6, setsPerGame = 3, matchTiebreakDecider = true },
        });
        Assert.Equal(HttpStatusCode.Created, league.StatusCode);
        var leagueId = (await league.Content.ReadFromJsonAsync<CreateLeagueResponse>())!.Id;

        var members = new List<Member>();
        foreach (var name in doubles ? new[] { "Ann", "Bob", "Cat" } : ["Una", "Vic"])
        {
            members.Add(await MemberAsync(factory, manager, clubId, name));
        }
        if (doubles)
        {
            members.Add(await MemberAsync(factory, manager, clubId, "Dan", holder: members[2]));
        }

        foreach (var member in members)
        {
            (await manager.PutAsync($"/leagues/{leagueId}/participants/{member.PlayerId}", null)).EnsureSuccessStatusCode();
        }

        Guid[] ladder;
        if (doubles)
        {
            var pairs = new List<Guid>();
            foreach (var (first, second) in new[] { (members[0], members[1]), (members[2], members[3]) })
            {
                var paired = await manager.PostAsJsonAsync(
                    $"/leagues/{leagueId}/teams", new { firstPlayerId = first.PlayerId, secondPlayerId = second.PlayerId });
                paired.EnsureSuccessStatusCode();
                pairs.Add((await paired.Content.ReadFromJsonAsync<PairTeamResponse>())!.Id);
            }
            ladder = [.. pairs];
        }
        else
        {
            var teams = (await manager.GetFromJsonAsync<GetLeagueResponse>($"/leagues/{leagueId}"))!.Teams;
            ladder = [.. members.Select(m => teams.Single(t => t.PlayerIds.Contains(m.PlayerId)).Id)];
        }

        (await manager.PostAsJsonAsync(
            $"/leagues/{leagueId}/start",
            new { ladder, divisions = new[] { ladder.Length }, leftOut = Array.Empty<Guid>(), removed = Array.Empty<Guid>() }))
            .EnsureSuccessStatusCode();
        var gameId = (await members[0].Client.GetFromJsonAsync<GetLeagueLadderResponse>($"/leagues/{leagueId}/ladder"))!
            .Divisions.Single().Games.Single().Id;
        return new Arranged(manager, leagueId, gameId, members);
    }

    private static Task<HttpResponseMessage> ArrangeAsync(Member player, Guid gameId, string? date, string? startTime = "18:30", string? court = null) =>
        player.Client.PutAsJsonAsync(
            $"/games/{gameId}/date", new { playerId = player.PlayerId, date, startTime = date is null ? null : startTime, court });

    private static async Task<GetGameResponse> GameOfAsync(Member player, Guid gameId) =>
        (await player.Client.GetFromJsonAsync<GetGameResponse>($"/games/{gameId}"))!;

    private static Guid[] UsersOf(IEnumerable<NotificationRecipient> recipients) => [.. recipients.Select(r => r.UserId).Order()];

    private static Guid[] Users(params Member[] members) => [.. members.Select(m => m.UserId).Distinct().Order()];

    [Fact]
    public async Task Agreeing_a_Date_emails_the_Games_other_Player_with_the_calendar_file_the_web_gives()
    {
        // The real channel: email, through the capturing sender.
        await using var factory = new Factory();
        var game = await GameAsync(factory);
        var (una, vic) = (game.Members[0], game.Members[1]);

        Assert.Equal(HttpStatusCode.NoContent, (await ArrangeAsync(una, game.GameId, Day(7, 20), court: "6 - astro")).StatusCode);
        var seen = await GameOfAsync(vic, game.GameId);
        await factory.DisposeAsync();

        // Una set it, so only Vic is told: each signed in once, and Vic has one email more.
        Assert.Equal((1, 2), (factory.Sender.SentTo(una.Email), factory.Sender.SentTo(vic.Email)));
        var email = factory.Sender.LastTo(vic.Email);
        var when = $"{new DateOnly(Year, 7, 20):ddd d MMM}, 18:30";
        Assert.Equal($"Your game's on: {when}", email.Subject);
        Assert.Contains("Una set the date for your game:", email.PlainText, StringComparison.Ordinal);
        Assert.Contains($"Una v Vic\n{when} · 6 - astro\nSummer Ladder, ", email.PlainText.ReplaceLineEndings("\n"), StringComparison.Ordinal);
        Assert.Contains($"\nhttp://localhost:3000/games/{game.GameId}\n", email.PlainText.ReplaceLineEndings("\n"), StringComparison.Ordinal);
        Assert.Contains("\nhttp://localhost:3000/profiles\n", email.PlainText.ReplaceLineEndings("\n"), StringComparison.Ordinal);
        Assert.Contains("http://localhost:3000/privacy", email.PlainText, StringComparison.Ordinal);
        Assert.Contains("Turn them off on Profiles", email.Html, StringComparison.Ordinal);

        // The file the Game's "Add to calendar" makes from the same Game (the web's route, from GET /games/{id}).
        var file = Assert.Single(email.Attachments!);
        Assert.Equal(($"game-{Year}-07-20.ics", "text/calendar"), (file.Name, file.ContentType));
        var sides = seen.Sides.Select(side => string.Join(" & ", side.Players.Select(p => p.Name)));
        var expected = GameCalendarFile.Write(
            new GameCalendarEvent(
                seen.Id,
                seen.Date!.Value,
                seen.StartTime,
                seen.TimeZone,
                seen.ScoreFormat.SetsPerGame,
                $"Tennis: {string.Join(" v ", sides)}",
                $"{seen.LeagueName}, {seen.ClubName}. Division {seen.Division}, Stage {seen.Stage.Number}.",
                seen.Court),
            ClockedTestFactory.Start);
        Assert.Equal(expected, Encoding.UTF8.GetString(file.Content));
        // Best of three, so two hours from 18:30 summer time.
        Assert.Contains($"DTSTART:{Year}0720T173000Z\r\nDTEND:{Year}0720T193000Z", expected, StringComparison.Ordinal);
    }

    [Fact]
    public async Task It_goes_to_each_User_holding_the_other_Players_once_and_only_when_the_Date_or_time_moves()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel);
        var game = await GameAsync(factory, doubles: true);
        var (ann, bob, cat, dan) = (game.Members[0], game.Members[1], game.Members[2], game.Members[3]);

        // Ann sets it: Bob, and the parent holding Cat and Dan, once.
        (await ArrangeAsync(ann, game.GameId, Day(7, 20))).EnsureSuccessStatusCode();
        // The same Date and time again, with a Court noted: nothing new to tell.
        (await ArrangeAsync(bob, game.GameId, Day(7, 20), court: "6 - astro")).EnsureSuccessStatusCode();
        // Cat moves the time: Ann and Bob, not the parent who moved it, though they hold Dan too.
        (await ArrangeAsync(cat, game.GameId, Day(7, 20), startTime: "19:00", court: "6 - astro")).EnsureSuccessStatusCode();
        // Cleared: nothing agreed, nothing to tell.
        (await ArrangeAsync(dan, game.GameId, null)).EnsureSuccessStatusCode();
        await factory.DisposeAsync();

        Assert.Collection(
            channel.Deliveries,
            set =>
            {
                Assert.Equal(new GameDateAgreed(game.GameId, ann.PlayerId, new DateOnly(Year, 7, 20), new TimeOnly(18, 30), null), set.Notification);
                Assert.Equal(Users(bob, cat), UsersOf(set.Recipients));
                Assert.Equal([.. new[] { bob.Email, cat.Email }.Order(StringComparer.Ordinal)], set.Recipients.Select(r => r.Email));
            },
            moved =>
            {
                Assert.Equal(new GameDateAgreed(game.GameId, cat.PlayerId, new DateOnly(Year, 7, 20), new TimeOnly(19, 0), "6 - astro"), moved.Notification);
                Assert.Equal(Users(ann, bob), UsersOf(moved.Recipients));
            });
    }

    [Fact]
    public async Task Turned_off_in_configuration_nothing_is_sent_and_the_Date_still_saves()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(false, channel);
        var game = await GameAsync(factory);

        Assert.Equal(HttpStatusCode.NoContent, (await ArrangeAsync(game.Members[0], game.GameId, Day(7, 20))).StatusCode);
        Assert.Equal(new DateOnly(Year, 7, 20), (await GameOfAsync(game.Members[1], game.GameId)).Date);
        await factory.DisposeAsync();

        Assert.Empty(channel.Deliveries);
    }

    [Fact]
    public async Task A_User_who_turns_them_off_on_Profiles_hears_nothing_and_the_others_still_do()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel);
        var game = await GameAsync(factory, doubles: true);
        var (ann, bob, cat) = (game.Members[0], game.Members[1], game.Members[2]);

        // On to start with; a switch left out is refused, not read as off.
        Assert.True((await bob.Client.GetFromJsonAsync<GetNotificationPreferenceResponse>("/notifications/preference"))!.On);
        Assert.Equal(HttpStatusCode.BadRequest, (await bob.Client.PutAsJsonAsync("/notifications/preference", new { })).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await bob.Client.PutAsJsonAsync("/notifications/preference", new { on = false })).StatusCode);
        Assert.False((await bob.Client.GetFromJsonAsync<GetNotificationPreferenceResponse>("/notifications/preference"))!.On);
        // Bob's switch is his own: the parent's is still on.
        Assert.True((await cat.Client.GetFromJsonAsync<GetNotificationPreferenceResponse>("/notifications/preference"))!.On);

        (await ArrangeAsync(ann, game.GameId, Day(7, 20))).EnsureSuccessStatusCode();
        // The switch is read as each is delivered: this one goes before he turns them on again.
        await channel.WaitForAsync(1);
        // On again, he hears of the next change.
        (await bob.Client.PutAsJsonAsync("/notifications/preference", new { on = true })).EnsureSuccessStatusCode();
        Assert.True((await bob.Client.GetFromJsonAsync<GetNotificationPreferenceResponse>("/notifications/preference"))!.On);
        (await ArrangeAsync(ann, game.GameId, Day(7, 21))).EnsureSuccessStatusCode();
        await factory.DisposeAsync();

        Assert.Equal(
            [Users(cat), Users(bob, cat)],
            channel.Deliveries.Select(delivery => UsersOf(delivery.Recipients)));
    }

    [Fact]
    public async Task A_channel_that_fails_leaves_the_Date_saved_is_logged_and_the_other_channels_still_go()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, new FailingChannel(), channel);
        var game = await GameAsync(factory);
        var (una, vic) = (game.Members[0], game.Members[1]);

        Assert.Equal(HttpStatusCode.NoContent, (await ArrangeAsync(una, game.GameId, Day(7, 20))).StatusCode);
        var saved = await GameOfAsync(vic, game.GameId);
        Assert.Equal((new DateOnly(Year, 7, 20), new TimeOnly(18, 30), "Una"), (saved.Date, saved.StartTime, saved.DateSetBy));
        await factory.DisposeAsync();

        Assert.Equal(Users(vic), UsersOf(Assert.Single(channel.Deliveries).Recipients));
        Assert.Contains(
            factory.Log.Errors,
            line => line.StartsWith(typeof(NotificationDispatcher).FullName!, StringComparison.Ordinal)
                && line.Contains("FailingChannel couldn't deliver a GameDateAgreed notification", StringComparison.Ordinal));
    }
}
