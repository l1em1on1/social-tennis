using System.Collections.Concurrent;
using System.Globalization;
using System.Net;
using System.Net.Http.Json;
using System.Text;
using Microsoft.AspNetCore.Hosting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Logging;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Auth.Contracts;
using SocialTennis.Api.Features.Games.Contracts;
using SocialTennis.Api.Features.Leagues.Contracts;
using SocialTennis.Api.Features.Notifications.Contracts;
using SocialTennis.Api.Features.Players.Contracts;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// Notifications (ADR-0040), through a Game's Date agreed or cleared: who hears of it, the two switches, the email with its
/// calendar file, and a failure that leaves the action as it was. A Social's invitation is
/// <c>NotificationsTests.SocialInvited.cs</c>.
/// </summary>
/// <remarks>
/// Each test has a host of its own and stops it before it looks at what was delivered: delivery happens after the
/// request has answered, and stopping delivers whatever is still queued, so by then everything raised has gone.
/// Most tests replace the channels with <see cref="RecordingChannel"/>, through DI alone: swapping the channel touches
/// nothing but the dispatch layer's registrations. The clock is <see cref="ClockedTestFactory"/>'s, in July.
/// </remarks>
public partial class NotificationsTests
{
    private static readonly int Year = ClockedTestFactory.Start.Year;

    private static string Day(int month, int day) => $"{Year}-{month:D2}-{day:D2}";

    /// <summary>A channel that records what it's given, in place of email.</summary>
    private sealed class RecordingChannel(DeliveryChannel channel = DeliveryChannel.InApp) : INotificationChannel
    {
        public DeliveryChannel Channel => channel;

        public ConcurrentQueue<(NotificationMessage Message, IReadOnlyList<NotificationRecipient> Recipients)> Deliveries { get; } = new();

        /// <summary>Records this Social's news alone: a job takes every Social there is, the other tests' in this class among them.</summary>
        public Guid? OnlySocialId { get; set; }

        public Task DeliverAsync(NotificationMessage message, IReadOnlyList<NotificationRecipient> recipients, CancellationToken cancellationToken)
        {
            if (OnlySocialId is null || message.Subject.SocialId == OnlySocialId)
            {
                Deliveries.Enqueue((message, recipients));
            }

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
        public DeliveryChannel Channel => DeliveryChannel.Push;

        public Task DeliverAsync(NotificationMessage message, IReadOnlyList<NotificationRecipient> recipients, CancellationToken cancellationToken) =>
            throw new InvalidOperationException("The provider is down.");
    }

    /// <summary>
    /// A channel whose first delivery stays under way until the test finishes it, or its token cuts it off, as a slow
    /// provider's would. It records each it delivers with the token it came with.
    /// </summary>
    private sealed class SlowChannel : INotificationChannel
    {
        public DeliveryChannel Channel => DeliveryChannel.InApp;

        private readonly TaskCompletionSource started = new(TaskCreationOptions.RunContinuationsAsynchronously);
        private readonly TaskCompletionSource finish = new(TaskCreationOptions.RunContinuationsAsynchronously);
        private int calls;

        public ConcurrentQueue<(NotificationMessage Message, CancellationToken Token)> Deliveries { get; } = new();

        /// <summary>The first delivery's token.</summary>
        public CancellationToken First { get; private set; }

        public Task FirstStarted => started.Task;

        public void FinishFirst() => finish.SetResult();

        public async Task DeliverAsync(NotificationMessage message, IReadOnlyList<NotificationRecipient> recipients, CancellationToken cancellationToken)
        {
            if (Interlocked.Increment(ref calls) == 1)
            {
                First = cancellationToken;
                started.SetResult();
                await finish.Task.WaitAsync(cancellationToken);
            }

            Deliveries.Enqueue((message, cancellationToken));
        }
    }

    /// <summary>Errors and the dispatcher’s delivery decisions.</summary>
    private sealed class DeliveryLog : ILoggerProvider
    {
        public ConcurrentQueue<string> Decisions { get; } = new();
        public ConcurrentQueue<string> Errors { get; } = new();

        public ILogger CreateLogger(string categoryName) => new Logger(this, categoryName);

        public void Dispose()
        {
        }

        private sealed class Logger(DeliveryLog log, string category) : ILogger
        {
            public IDisposable? BeginScope<TState>(TState state)
                where TState : notnull => null;

            public bool IsEnabled(LogLevel logLevel) => logLevel >= LogLevel.Error || (logLevel == LogLevel.Information && category == typeof(NotificationDispatcher).FullName);

            public void Log<TState>(
                LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter)
            {
                if (logLevel == LogLevel.Information && IsEnabled(logLevel))
                {
                    log.Decisions.Enqueue(formatter(state, exception));
                }
                else if (logLevel >= LogLevel.Error)
                {
                    log.Errors.Enqueue($"{category}: {formatter(state, exception)}");
                }
            }
        }
    }

    /// <summary>The test app with notifications on (unless <paramref name="enabled"/> says not), and these channels in place of email, if any.</summary>
    private sealed class Factory(bool enabled = true, params INotificationChannel[] channels) : ClockedTestFactory
    {
        public bool GameEmail { get; init; }

        /// <summary>Whether asking to join a Club tells its managers: off, or every member a test adds would.</summary>
        public bool Approvals { get; init; }

        /// <summary>Whether a week opening for replies tells members: off, or opening one early in any other test would.</summary>
        public bool Openings { get; init; }

        /// <summary>Whether a Club or League answers those who ask, and says a Stage opened: off, or every test's own setting up would.</summary>
        public bool Leagues { get; init; }

        /// <summary>In place of the browsers' push services, with a signing key: without one, push is off.</summary>
        public PushService? Push { get; init; }

        public DeliveryLog Log { get; } = new();

        protected override string? OwnDatabase => "tennis_test_notifications";

        /// <summary>How many Notifications are stored for the User, whatever they may see.</summary>
        public async Task<int> KeptNotificationsAsync(Guid userId)
        {
            await using var scope = Services.CreateAsyncScope();
            return await scope.ServiceProvider.GetRequiredService<TennisDbContext>().UserNotifications.CountAsync(n => n.UserId == userId);
        }

        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            base.ConfigureWebHost(builder);
            builder.UseSetting("Notifications:Enabled", enabled ? "true" : "false");
            if (!Approvals)
            {
                builder.UseSetting("Notifications:Routes:ApprovalWaiting:InApp", "false");
                builder.UseSetting("Notifications:Routes:ApprovalWaiting:Push", "false");
            }
            if (!Openings)
            {
                builder.UseSetting("Notifications:Routes:SocialWeekOpened:InApp", "false");
                builder.UseSetting("Notifications:Routes:SocialWeekOpened:Push", "false");
            }
            if (!Leagues)
            {
                foreach (var kind in new[] { nameof(ClubJoinAnswered), nameof(LeagueJoinAnswered), nameof(WithdrawalAnswered), nameof(LeagueStageOpened), nameof(LeagueRequestWaiting) })
                {
                    builder.UseSetting($"Notifications:Routes:{kind}:InApp", "false");
                }
            }
            if (GameEmail)
            {
                builder.UseSetting("Notifications:Routes:GameDateAgreed:Email", "true");
            }
            if (Push is { } push)
            {
                builder.UseSetting("Push:SigningKey", PushService.SigningKey);
                builder.ConfigureServices(services =>
                    services.AddHttpClient(PushChannel.ClientName).ConfigurePrimaryHttpMessageHandler(() => push));
            }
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

    private sealed record Arranged(HttpClient Manager, Guid ClubId, Guid LeagueId, Guid GameId, IReadOnlyList<Member> Members);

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
    /// Ann &amp; Bob v Cat &amp; Dan, Cat and Dan held by one User (a parent and a child). With
    /// <paramref name="foursomes"/>, Ann, Bob, Cat and Dan each have a Team of one, on the ladder in that order, and the
    /// Game is the Division's first: Ann &amp; Bob v Cat &amp; Dan.
    /// </summary>
    private static async Task<Arranged> GameAsync(Factory factory, bool doubles = false, bool foursomes = false)
    {
        var clubId = await factory.NewClubAsync();
        var manager = await factory.CreateManagerClientAsync(clubId);

        var leagueId = await ClubArrangements.CreateLeagueAsync(manager, clubId, ClubArrangements.ALeague(
            foursomes ? "Foursomes" : doubles ? "DoublesMix" : "SinglesMixed",
            name: "Summer Ladder",
            startDate: Day(7, 1),
            endDate: Day(9, 30),
            scoreFormat: new { gamesPerSet = 6, setsPerGame = 3, matchTiebreakDecider = true }));

        var members = new List<Member>();
        foreach (var name in foursomes ? new[] { "Ann", "Bob", "Cat", "Dan" } : doubles ? ["Ann", "Bob", "Cat"] : ["Una", "Vic"])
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
        var games = (await members[0].Client.GetFromJsonAsync<GetLeagueLadderResponse>($"/leagues/{leagueId}/ladder"))!
            .Divisions.Single().Games;
        var gameId = (foursomes ? games[0] : games.Single()).Id;
        return new Arranged(manager, clubId, leagueId, gameId, members);
    }

    /// <summary>A queue of its own on the test app's services, which the test starts and stops itself.</summary>
    private static InProcessNotificationQueue QueueOf(Factory factory) =>
        new(factory.Services.GetRequiredService<IServiceScopeFactory>(), factory.Services.GetRequiredService<ILogger<InProcessNotificationQueue>>());

    /// <summary>
    /// One Date agreed by Una, 20 July, told to Vic three times, with Courts 1 to 3 to tell them apart. The Date is
    /// stored without the app raising it, so these three are all there is to deliver.
    /// </summary>
    private static async Task<QueuedNotification[]> ThreeForAsync(Factory factory, Arranged game)
    {
        var (una, vic) = (game.Members[0], game.Members[1]);
        var date = new DateOnly(Year, 7, 20);
        await using var scope = factory.Services.CreateAsyncScope();
        await scope.ServiceProvider.GetRequiredService<TennisDbContext>().Games
            .Where(g => g.Id == game.GameId)
            .ExecuteUpdateAsync(set => set.SetProperty(g => g.Date, date));
        return
        [
            .. Enumerable.Range(1, 3).Select(court => new QueuedNotification(
                new GameDateAgreed(game.GameId, una.PlayerId, date, null, $"{court}"),
                NotificationAudience.HoldersOf([vic.PlayerId], game.ClubId, una.UserId))),
        ];
    }

    private static Task<HttpResponseMessage> ArrangeAsync(Member player, Guid gameId, string? date, string? startTime = "18:30", string? court = null) =>
        player.Client.PutAsJsonAsync(
            $"/games/{gameId}/players/{player.PlayerId}/date", new { date, startTime = date is null ? null : startTime, court });

    private static async Task<GetGameResponse> GameOfAsync(Member player, Guid gameId) =>
        (await player.Client.GetFromJsonAsync<GetGameResponse>($"/games/{gameId}"))!;

    /// <summary>A day in July or so as the Game says it once agreed: "Sat 20 Jul, 18:30".</summary>
    private static string When(int month, int day, string? time = null)
    {
        var date = new DateOnly(Year, month, day).ToString("ddd d MMM", CultureInfo.InvariantCulture);
        return time is null ? date : $"{date}, {time}";
    }

    /// <summary>A Game's Date agreed, as its message's title says it.</summary>
    private static string Title(int month, int day, string? time = null) => $"Your game's on: {When(month, day, time)}";

    /// <summary>A Game's Date cleared, as its message's title says it.</summary>
    private static string ClearedTitle(int month, int day, string? time = null) => $"Your game's not on {When(month, day, time)} any more";

    /// <summary>
    /// The User's Notifications in the app, once they're as the test waits for: they're kept after the request that
    /// raised them has answered, and a stopped host can't be asked.
    /// </summary>
    private static async Task<GetNotificationsResponse> InboxAsync(HttpClient client, Func<GetNotificationsResponse, bool> until)
    {
        var deadline = DateTimeOffset.UtcNow.AddSeconds(30);
        while (true)
        {
            var inbox = (await client.GetFromJsonAsync<GetNotificationsResponse>("/notifications"))!;
            if (until(inbox))
            {
                return inbox;
            }
            Assert.True(DateTimeOffset.UtcNow < deadline, $"Not there in time; {inbox.Notifications.Count} kept.");
            await Task.Delay(TimeSpan.FromMilliseconds(20));
        }
    }

    private static Guid[] UsersOf(IEnumerable<NotificationRecipient> recipients) => [.. recipients.Select(r => r.UserId).Order()];

    private static Guid[] Users(params Member[] members) => [.. members.Select(m => m.UserId).Distinct().Order()];

    [Fact]
    public async Task Default_routes_keep_sign_in_email_but_send_no_game_or_social_email()
    {
        await using var factory = new Factory();
        var game = await GameAsync(factory);
        var social = await InvitationOnlySocialAsync(factory);
        var ann = await MemberAsync(factory, social.Manager, social.ClubId, "Ann");

        Assert.Equal(HttpStatusCode.NoContent, (await ArrangeAsync(game.Members[0], game.GameId, Day(7, 20))).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await social.Manager.PutAsync($"/socials/{social.SocialId}/invitations/{ann.PlayerId}", null)).StatusCode);
        await factory.DisposeAsync();

        Assert.Equal(1, factory.Sender.SentTo(game.Members[1].Email));
        Assert.Equal(1, factory.Sender.SentTo(ann.Email));
        Assert.Empty(factory.Log.Errors);
    }

    [Fact]
    public async Task Game_dates_allow_push_but_social_invitations_only_allow_in_app()
    {
        var push = new RecordingChannel(DeliveryChannel.Push);
        var inbox = new RecordingChannel();
        await using var factory = new Factory(true, push, inbox);
        var game = await GameAsync(factory);
        var social = await InvitationOnlySocialAsync(factory);
        var ann = await MemberAsync(factory, social.Manager, social.ClubId, "Ann");

        Assert.Equal(HttpStatusCode.NoContent, (await ArrangeAsync(game.Members[0], game.GameId, Day(7, 20))).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await social.Manager.PutAsync($"/socials/{social.SocialId}/invitations/{ann.PlayerId}", null)).StatusCode);
        await factory.DisposeAsync();

        Assert.Equal(Users(game.Members[1]), UsersOf(Assert.Single(push.Deliveries).Recipients));
        Assert.Equal(2, inbox.Deliveries.Count);
        Assert.Contains(inbox.Deliveries, delivery => delivery.Recipients.Any(user => user.UserId == ann.UserId));
    }

    [Fact]
    public void Only_explicit_channels_are_allowed_for_each_event()
    {
        var options = new NotificationOptions
        {
            Routes =
            {
                [nameof(GameDateAgreed)] = new() { [DeliveryChannel.Push] = true },
                [nameof(SocialInvited)] = new(),
            },
        };
        Assert.True(options.Allows(nameof(GameDateAgreed), DeliveryChannel.Push));
        Assert.False(options.Allows(nameof(GameDateAgreed), DeliveryChannel.Email));
        Assert.False(options.Allows(nameof(SocialInvited), DeliveryChannel.Push));
        Assert.False(options.Allows("Unknown", DeliveryChannel.Email));
    }

    [Fact]
    public async Task Agreeing_a_Date_emails_the_Games_other_Player_with_the_calendar_file_the_web_gives()
    {
        // The real channel: email, through the capturing sender.
        await using var factory = new Factory { GameEmail = true };
        var game = await GameAsync(factory);
        var (una, vic) = (game.Members[0], game.Members[1]);

        Assert.Equal(HttpStatusCode.NoContent, (await ArrangeAsync(una, game.GameId, Day(7, 20), court: "6 - astro")).StatusCode);
        var seen = await GameOfAsync(vic, game.GameId);
        await factory.DisposeAsync();

        // Una set it, so only Vic is told: each signed in once, and Vic has one email more.
        Assert.Equal((1, 2), (factory.Sender.SentTo(una.Email), factory.Sender.SentTo(vic.Email)));
        var email = factory.Sender.LastTo(vic.Email);
        var title = Title(7, 20, "18:30");
        Assert.Equal(title, email.Subject);
        // The email template, with the composer's lines and link, and the notifications' footer.
        Assert.Equal(
            $"""
            {title}

            Una set the date for your game.

            Una v Vic

            {When(7, 20, "18:30")} · 6 - astro

            Summer Ladder, {seen.ClubName}

            See the game:
            http://localhost:3000/games/{game.GameId}

            Turn these emails off on Profiles:
            http://localhost:3000/profiles

            How we use your data:
            http://localhost:3000/privacy

            """,
            email.PlainText.ReplaceLineEndings("\n"));
        Assert.Contains($"<h1>{WebUtility.HtmlEncode(title)}</h1>", email.Html, StringComparison.Ordinal);
        Assert.Contains($"href=\"http://localhost:3000/games/{game.GameId}\"", email.Html, StringComparison.Ordinal);
        Assert.Contains(">See the game</a>", email.Html, StringComparison.Ordinal);
        Assert.Contains("<a href=\"http://localhost:3000/profiles\">Turn these emails off on Profiles</a>", email.Html, StringComparison.Ordinal);
        Assert.Contains("<a href=\"http://localhost:3000/privacy\">How we use your data</a>", email.Html, StringComparison.Ordinal);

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
    public async Task It_goes_to_each_User_holding_the_other_Players_once_and_only_when_the_Date_or_time_changes()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel);
        var game = await GameAsync(factory, doubles: true);
        var (ann, bob, cat, dan) = (game.Members[0], game.Members[1], game.Members[2], game.Members[3]);

        // Ann sets it: Bob, and the parent holding Cat and Dan, once. Each is waited for before the next
        // change: read as it's sent, it says what's agreed by then, and nothing once that's cleared.
        (await ArrangeAsync(ann, game.GameId, Day(7, 20))).EnsureSuccessStatusCode();
        await channel.WaitForAsync(1);
        // The same Date and time again, with a Court noted: nothing new to tell.
        (await ArrangeAsync(bob, game.GameId, Day(7, 20), court: "6 - astro")).EnsureSuccessStatusCode();
        // Cat moves the time: Ann and Bob, not the parent who moved it, though they hold Dan too.
        (await ArrangeAsync(cat, game.GameId, Day(7, 20), startTime: "19:00", court: "6 - astro")).EnsureSuccessStatusCode();
        // The match as the Match screen names it.
        var match = string.Join(" v ", (await GameOfAsync(ann, game.GameId)).Sides.Select(side => string.Join(" & ", side.Players.Select(p => p.Name))));
        var clubName = (await game.Manager.GetClubAsync(game.ClubId)).Name;
        await channel.WaitForAsync(2);
        // Dan clears it: Ann and Bob again. Cleared already, clearing it once more is no news.
        (await ArrangeAsync(dan, game.GameId, null)).EnsureSuccessStatusCode();
        await channel.WaitForAsync(3);
        (await ArrangeAsync(dan, game.GameId, null)).EnsureSuccessStatusCode();
        await factory.DisposeAsync();

        Assert.Collection(
            channel.Deliveries,
            set =>
            {
                // What the composer wrote, the same for every channel: no HTML, no addresses.
                Assert.Equal(Title(7, 20, "18:30"), set.Message.Title);
                Assert.Equal(["Ann set the date for your game.", match, When(7, 20, "18:30")], set.Message.Lines.Take(3));
                Assert.Equal($"Summer Ladder, {clubName}", set.Message.Lines[3]);
                Assert.Equal(new NotificationLink("See the game", $"/games/{game.GameId}"), set.Message.Link);
                Assert.Equal($"game-{Year}-07-20.ics", Assert.Single(set.Message.Attachments).Name);
                Assert.Equal(Users(bob, cat), UsersOf(set.Recipients));
                Assert.Equal([.. new[] { bob.Email, cat.Email }.Order(StringComparer.Ordinal)], set.Recipients.Select(r => r.Email));
            },
            moved =>
            {
                Assert.Equal(Title(7, 20, "19:00"), moved.Message.Title);
                Assert.Equal(["Cat set the date for your game.", match, $"{When(7, 20, "19:00")} · 6 - astro"], moved.Message.Lines.Take(3));
                Assert.Equal(Users(ann, bob), UsersOf(moved.Recipients));
            },
            cleared =>
            {
                Assert.Equal(ClearedTitle(7, 20, "19:00"), cleared.Message.Title);
                Assert.Equal(["Dan cleared the date for your game.", match, $"Summer Ladder, {clubName}"], cleared.Message.Lines);
                Assert.Equal(new NotificationLink("See the game", $"/games/{game.GameId}"), cleared.Message.Link);
                Assert.Empty(cleared.Message.Attachments);
                Assert.Equal(Users(ann, bob), UsersOf(cleared.Recipients));
            });
    }

    [Fact]
    public async Task In_Foursomes_it_names_each_Sides_Players_as_the_Match_screen_does()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel);
        var game = await GameAsync(factory, foursomes: true);

        (await ArrangeAsync(game.Members[0], game.GameId, Day(7, 20))).EnsureSuccessStatusCode();
        var match = string.Join(" v ", (await GameOfAsync(game.Members[0], game.GameId)).Sides.Select(side => string.Join(" & ", side.Players.Select(p => p.Name))));
        await channel.WaitForAsync(1);
        await factory.DisposeAsync();

        // Each Side's two Teams, the higher on the ladder first.
        Assert.Equal("Ann & Bob v Cat & Dan", match);
        Assert.Equal(match, Assert.Single(channel.Deliveries).Message.Lines[1]);
    }

    [Fact]
    public async Task A_Player_no_longer_in_the_Club_hears_nothing_of_its_Games_as_it_is_delivered()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel);
        var game = await GameAsync(factory, doubles: true);
        var (ann, bob, cat, dan) = (game.Members[0], game.Members[1], game.Members[2], game.Members[3]);
        // Bob is removed, and Cat leaves: the parent still holds Dan, in the Club and in the Game.
        (await game.Manager.DeleteAsync($"/clubs/{game.ClubId}/members/{bob.PlayerId}")).EnsureSuccessStatusCode();
        (await cat.Client.DeleteAsync($"/players/{cat.PlayerId}/clubs/{game.ClubId}")).EnsureSuccessStatusCode();

        // Ann sets it: the parent, for Dan, and not Bob.
        (await ArrangeAsync(ann, game.GameId, Day(7, 20))).EnsureSuccessStatusCode();
        // Dan is removed too: Ann moves it, and nobody's left to tell.
        await channel.WaitForAsync(1);
        (await game.Manager.DeleteAsync($"/clubs/{game.ClubId}/members/{dan.PlayerId}")).EnsureSuccessStatusCode();
        (await ArrangeAsync(ann, game.GameId, Day(7, 21))).EnsureSuccessStatusCode();
        await factory.DisposeAsync();

        Assert.Equal(Users(dan), UsersOf(Assert.Single(channel.Deliveries).Recipients));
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

        Assert.Contains("Notifications:Enabled is off, skipping GameDateAgreed", factory.Log.Decisions);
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

    private static async Task SwitchGroupAsync(Member member, string group, bool on) =>
        Assert.Equal(
            HttpStatusCode.NoContent,
            (await member.Client.PutAsJsonAsync($"/notifications/preference/groups/{group}", new { on })).StatusCode);

    private static async Task<GetNotificationPreferenceResponse> SwitchesAsync(Member member) =>
        (await member.Client.GetFromJsonAsync<GetNotificationPreferenceResponse>("/notifications/preference"))!;

    [Fact]
    public async Task A_group_turned_off_stops_its_kinds_on_every_channel_and_the_other_group_still_comes()
    {
        var channels = new[] { new RecordingChannel(), new RecordingChannel(DeliveryChannel.Push) };
        await using var factory = new Factory(true, channels[0], channels[1]);
        var game = await GameAsync(factory);
        var (ann, bob) = (game.Members[0], game.Members[1]);
        var social = await InvitationOnlySocialAsync(factory);
        var inSocial = await MemberAsync(factory, social.Manager, social.ClubId, "Bob", holder: bob);
        (await social.Manager.PutAsync($"/clubs/{social.ClubId}/members/{inSocial.PlayerId}/approval", null)).EnsureSuccessStatusCode();
        var invite = $"/socials/{social.SocialId}/invitations/{inSocial.PlayerId}";

        // Games off: he hears of the invitation, and not of the Date.
        await SwitchGroupAsync(bob, "Games", on: false);
        (await ArrangeAsync(ann, game.GameId, Day(7, 20))).EnsureSuccessStatusCode();
        (await social.Manager.PutAsync(invite, null)).EnsureSuccessStatusCode();
        await channels[0].WaitForAsync(1);
        // Socials off in its place: the Date, and not the invitation.
        await SwitchGroupAsync(bob, "Games", on: true);
        await SwitchGroupAsync(bob, "Socials", on: false);
        (await social.Manager.DeleteAsync(invite)).EnsureSuccessStatusCode();
        (await social.Manager.PutAsync(invite, null)).EnsureSuccessStatusCode();
        (await ArrangeAsync(ann, game.GameId, Day(7, 21))).EnsureSuccessStatusCode();
        await factory.DisposeAsync();

        string[] heard = ["You're invited to Secret Social", Title(7, 21, "18:30")];
        Assert.Equal(heard, channels[0].Deliveries.Select(delivery => delivery.Message.Title));
        // Push has a route for a Date alone.
        Assert.Equal(heard[1..], channels[1].Deliveries.Select(delivery => delivery.Message.Title));
        Assert.All(channels.SelectMany(channel => channel.Deliveries), delivery => Assert.Equal(Users(bob), UsersOf(delivery.Recipients)));
    }

    [Fact]
    public async Task The_groups_are_on_to_start_with_each_on_its_own_and_kept_while_the_main_switch_is_off()
    {
        await using var factory = new Factory(true, new RecordingChannel());
        var game = await GameAsync(factory);
        var (ann, bob) = (game.Members[0], game.Members[1]);
        Assert.Equal(new(On: true, Games: true, Socials: true, Leagues: true, Managing: null, ManagingPushed: false), await SwitchesAsync(bob));

        await SwitchGroupAsync(bob, "Socials", on: false);
        // Off again changes nothing, and so does on for one that is.
        await SwitchGroupAsync(bob, "Socials", on: false);
        await SwitchGroupAsync(bob, "Games", on: true);
        Assert.Equal(new(On: true, Games: true, Socials: false, Leagues: true, Managing: null, ManagingPushed: false), await SwitchesAsync(bob));
        Assert.Equal(new(On: true, Games: true, Socials: true, Leagues: true, Managing: null, ManagingPushed: false), await SwitchesAsync(ann));

        (await bob.Client.PutAsJsonAsync("/notifications/preference", new { on = false })).EnsureSuccessStatusCode();
        Assert.Equal(new(On: false, Games: true, Socials: false, Leagues: true, Managing: null, ManagingPushed: false), await SwitchesAsync(bob));
        (await bob.Client.PutAsJsonAsync("/notifications/preference", new { on = true })).EnsureSuccessStatusCode();
        Assert.Equal(new(On: true, Games: true, Socials: false, Leagues: true, Managing: null, ManagingPushed: false), await SwitchesAsync(bob));

        // A switch left out is refused, not read as off, and a group there isn't is no page.
        Assert.Equal(HttpStatusCode.BadRequest, (await bob.Client.PutAsJsonAsync("/notifications/preference/groups/Games", new { })).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await bob.Client.PutAsJsonAsync("/notifications/preference/groups/None", new { on = false })).StatusCode);
    }

    [Fact]
    public async Task A_channel_that_fails_leaves_the_Date_saved_is_logged_and_the_other_channels_still_go()
    {
        var channel = new RecordingChannel();
        var email = new RecordingChannel(DeliveryChannel.Email);
        await using var factory = new Factory(true, new FailingChannel(), channel, email);
        var game = await GameAsync(factory);
        var (una, vic) = (game.Members[0], game.Members[1]);

        Assert.Equal(HttpStatusCode.NoContent, (await ArrangeAsync(una, game.GameId, Day(7, 20))).StatusCode);
        var saved = await GameOfAsync(vic, game.GameId);
        Assert.Equal((new DateOnly(Year, 7, 20), new TimeOnly(18, 30), "Una"), (saved.Date, saved.StartTime, saved.DateSetBy));
        await factory.DisposeAsync();

        Assert.Equal(Users(vic), UsersOf(Assert.Single(channel.Deliveries).Recipients));
        Assert.Empty(email.Deliveries);
        Assert.Contains(
            factory.Log.Errors,
            line => line.StartsWith(typeof(NotificationDispatcher).FullName!, StringComparison.Ordinal)
                && line.Contains("FailingChannel couldn't deliver a GameDateAgreed notification", StringComparison.Ordinal));
    }

    [Fact]
    public async Task A_Substitute_hears_of_it_in_place_of_the_Player_they_stand_in_for_and_not_when_they_set_it()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel);
        var game = await GameAsync(factory);
        var (una, vic) = (game.Members[0], game.Members[1]);
        // Sam, in the Club but not the League, stands in for Vic.
        var sam = await MemberAsync(factory, game.Manager, game.ClubId, "Sam");
        (await vic.Client.PutAsJsonAsync($"/games/{game.GameId}/players/{vic.PlayerId}/substitutes/{vic.PlayerId}", new { substituteId = sam.PlayerId }))
            .EnsureSuccessStatusCode();

        await channel.WaitForAsync(1);

        // Una sets it: Sam, who plays it, and not Vic, who doesn't.
        (await ArrangeAsync(una, game.GameId, Day(7, 20))).EnsureSuccessStatusCode();
        await channel.WaitForAsync(2);
        // Sam moves the time: Una, not Sam who moved it, and still not Vic.
        (await ArrangeAsync(sam, game.GameId, Day(7, 20), startTime: "19:00")).EnsureSuccessStatusCode();
        await factory.DisposeAsync();

        Assert.Collection(
            // Not the first, which told Sam of being named.
            channel.Deliveries.Skip(1),
            set => Assert.Equal(Users(sam), UsersOf(set.Recipients)),
            moved =>
            {
                Assert.Equal(Title(7, 20, "19:00"), moved.Message.Title);
                Assert.Equal(["Sam set the date for your game.", "Una v Sam"], moved.Message.Lines.Take(2));
                Assert.Equal(Users(una), UsersOf(moved.Recipients));
            });
    }

    /// <summary>A kind of notification no composer writes: only a test can raise one (see NotificationComposersTests).</summary>
    private sealed record Unwritten : Notification
    {
        public override NotificationGroups Group => NotificationGroups.Games;
    }

    [Fact]
    public async Task A_kind_no_composer_writes_is_logged_and_nothing_is_sent()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel);
        var game = await GameAsync(factory);
        var (una, vic) = (game.Members[0], game.Members[1]);
        using var queue = QueueOf(factory);
        await queue.StartAsync(CancellationToken.None);

        queue.Enqueue(new QueuedNotification(new Unwritten(), NotificationAudience.HoldersOf([vic.PlayerId], game.ClubId, una.UserId)));
        await queue.StopAsync(CancellationToken.None).WaitAsync(TimeSpan.FromSeconds(30));

        Assert.Empty(channel.Deliveries);
        Assert.Contains(
            factory.Log.Errors,
            line => line.Contains("No composer writes Unwritten notifications, so one wasn't sent", StringComparison.Ordinal));
    }

    [Fact]
    public async Task Stopping_finishes_the_one_under_way_and_delivers_the_rest_in_the_stop_not_the_background_service()
    {
        var channel = new SlowChannel();
        await using var factory = new Factory(true, channel);
        var game = await GameAsync(factory);
        using var queue = QueueOf(factory);
        await queue.StartAsync(CancellationToken.None);
        var raised = await ThreeForAsync(factory, game);
        foreach (var notification in raised)
        {
            queue.Enqueue(notification);
        }

        await channel.FirstStarted.WaitAsync(TimeSpan.FromSeconds(30));
        using var shutdown = new CancellationTokenSource();
        // Asked twice at once, as the test host asks: one stop, on the first's token, which both wait for.
        var stopping = Task.WhenAll(queue.StopAsync(shutdown.Token), queue.StopAsync(CancellationToken.None));
        // Asked to stop, it doesn't cut off the one under way.
        Assert.False(channel.First.IsCancellationRequested);
        channel.FinishFirst();
        await stopping.WaitAsync(TimeSpan.FromSeconds(30));

        // All three went: the first from the background service, then the other two from the stop, with the
        // shutdown's token, since the background service stops reading once it's asked to stop.
        Assert.Equal([$"{When(7, 20)} · 1", $"{When(7, 20)} · 2", $"{When(7, 20)} · 3"], channel.Deliveries.Select(d => d.Message.Lines[2]));
        Assert.Equal([false, true, true], channel.Deliveries.Select(d => d.Token == shutdown.Token));
        Assert.DoesNotContain(factory.Log.Errors, line => line.Contains("still queued", StringComparison.Ordinal));
    }

    [Fact]
    public async Task A_stop_that_runs_out_of_time_cuts_off_the_one_under_way_and_logs_how_many_were_left()
    {
        var channel = new SlowChannel();
        await using var factory = new Factory(true, channel);
        var game = await GameAsync(factory);
        using var queue = QueueOf(factory);
        await queue.StartAsync(CancellationToken.None);
        foreach (var notification in await ThreeForAsync(factory, game))
        {
            queue.Enqueue(notification);
        }

        await channel.FirstStarted.WaitAsync(TimeSpan.FromSeconds(30));
        // The shutdown timeout, short: the first is never finished.
        using var shutdown = new CancellationTokenSource(TimeSpan.FromMilliseconds(200));
        await queue.StopAsync(shutdown.Token).WaitAsync(TimeSpan.FromSeconds(30));

        Assert.True(channel.First.IsCancellationRequested);
        Assert.Empty(channel.Deliveries);
        Assert.Contains(
            factory.Log.Errors,
            line => line.Contains("The API stopped with 2 notifications still queued", StringComparison.Ordinal));
    }
}
