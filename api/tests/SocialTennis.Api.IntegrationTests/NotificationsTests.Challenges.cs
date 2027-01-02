using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Challenges.Contracts;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.IntegrationTests;

public partial class NotificationsTests
{
    private static async Task<Guid> ChallengeAsync(Member by, Guid clubId, params Member[] others)
    {
        var made = await by.Client.PostAsJsonAsync($"/clubs/{clubId}/players/{by.PlayerId}/challenges", new
        {
            kind = "Private",
            partnerId = others.Length == 3 ? others[0].PlayerId : (Guid?)null,
            opponentIds = others.TakeLast(others.Length == 3 ? 2 : 1).Select(m => m.PlayerId),
            date = Day(7, 20),
            startTime = "18:30",
        });
        made.EnsureSuccessStatusCode();
        return (await made.Content.ReadFromJsonAsync<CreateChallengeResponse>())!.Id;
    }

    private static async Task SaysAsync(Member member, Guid challengeId, string what) =>
        (await member.Client.PutAsync($"/challenges/{challengeId}/players/{member.PlayerId}/{what}", null)).EnsureSuccessStatusCode();

    private static async Task MoveAsync(Member member, Guid challengeId, int day, string court) =>
        (await member.Client.PutAsJsonAsync(
            $"/challenges/{challengeId}/players/{member.PlayerId}/date", new { date = Day(7, day), startTime = "18:30", court })).EnsureSuccessStatusCode();

    /// <summary>Its upsert as it was, which runs on this schema while a release swaps the two.</summary>
    [Fact]
    public async Task The_version_before_challenges_still_replaces_its_own_news()
    {
        await using var factory = new Factory();
        var game = await GameAsync(factory);
        var (una, vic) = (game.Members[0], game.Members[1]);
        await using var scope = factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<TennisDbContext>();
        Task TellAsync(string title) => db.Database.ExecuteSqlAsync(
            $"""
            INSERT INTO "UserNotifications" ("Id", "UserId", "GameId", "Opening", "Title", "Lines", "SentAt")
            SELECT gen_random_uuid(), u."Id", {game.GameId}::uuid, false, {title}, {Array.Empty<string>()}, {factory.Clock.Now}
            FROM "Users" u
            WHERE u."Id" IN ({una.UserId}, {vic.UserId})
            ON CONFLICT ("UserId", "GameId", "SocialId", "PlayerId", "WeekDate", "ClubId", "TakenOffPlayerId", "LeagueId", "CoachingSessionId") DO UPDATE SET
                "Title" = EXCLUDED."Title", "ReadAt" = NULL
            """);

        await TellAsync("First");
        await db.UserNotifications.Where(n => n.GameId == game.GameId).ExecuteUpdateAsync(set => set.SetProperty(n => n.ReadAt, factory.Clock.Now));
        await TellAsync("Second");

        var kept = await db.UserNotifications.Where(n => n.GameId == game.GameId).Select(n => new { n.Title, n.ReadAt }).ToListAsync();
        Assert.Equal(2, kept.Count);
        Assert.All(kept, n => Assert.Equal(("Second", null), (n.Title, n.ReadAt)));
    }

    [Fact]
    public async Task A_challenge_tells_the_others_of_it_of_a_change_of_the_last_yes_and_of_its_end()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel);
        var clubId = await factory.NewClubAsync();
        var manager = await factory.CreateManagerClientAsync(clubId);
        var ann = await MemberAsync(factory, manager, clubId, "Ann");
        var bob = await MemberAsync(factory, manager, clubId, "Bob");
        var cat = await MemberAsync(factory, manager, clubId, "Cat");
        // A parent, told once for both.
        var dan = await MemberAsync(factory, manager, clubId, "Dan", holder: cat);

        var id = await ChallengeAsync(ann, clubId, bob, cat, dan);
        await channel.WaitForAsync(1);
        await SaysAsync(cat, id, "accepted");
        await MoveAsync(bob, id, 21, "2");
        await MoveAsync(bob, id, 21, "2");
        await channel.WaitForAsync(2);
        await SaysAsync(bob, id, "accepted");
        await channel.WaitForAsync(3);
        await SaysAsync(ann, id, "cancelled");
        await channel.WaitForAsync(4);
        var declined = await ChallengeAsync(ann, clubId, bob);
        await channel.WaitForAsync(5);
        await SaysAsync(bob, declined, "declined");
        await factory.DisposeAsync();

        (string Title, Guid[] Told)[] expected =
        [
            ($"Ann challenged you: {When(7, 20, "18:30")}", [bob.UserId, cat.UserId]),
            ($"Your challenge has changed: {When(7, 21, "18:30")}", [ann.UserId, cat.UserId]),
            ($"Your challenge is on: {When(7, 21, "18:30")}", [ann.UserId, cat.UserId]),
            ($"Your challenge is off: {When(7, 21, "18:30")}", [bob.UserId, cat.UserId]),
            ($"Ann challenged you: {When(7, 20, "18:30")}", [bob.UserId]),
            ($"Your challenge is off: {When(7, 20, "18:30")}", [ann.UserId]),
        ];
        Assert.Equal(expected.Select(e => e.Title), channel.Deliveries.Select(d => d.Message.Title));
        Assert.All(expected.Zip(channel.Deliveries), pair => Assert.Equal(pair.First.Told.Order(), UsersOf(pair.Second.Recipients).Order()));
        var (made, changed) = (channel.Deliveries.First().Message, channel.Deliveries.ElementAt(1).Message);
        Assert.Contains("Ann & Bob v Cat & Dan", made.Lines);
        Assert.Contains("It's private: only its players see it.", made.Lines);
        Assert.Contains($"{When(7, 21, "18:30")} · 2", changed.Lines);
        Assert.Contains("Not everyone has said yes yet.", changed.Lines);
        Assert.Equal(new NotificationLink("See the challenge", $"/challenges/{id}"), made.Link);
        Assert.Contains("Bob can't make it.", channel.Deliveries.Last().Message.Lines);
        Assert.All(channel.Deliveries, d => Assert.DoesNotContain("Ann", d.Message.LockScreen));
    }

    [Fact]
    public async Task Someone_leaving_the_club_tells_the_others_their_challenge_is_off()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel);
        var clubId = await factory.NewClubAsync();
        var manager = await factory.CreateManagerClientAsync(clubId);
        var (ann, bob) = (await MemberAsync(factory, manager, clubId, "Ann"), await MemberAsync(factory, manager, clubId, "Bob"));
        await ChallengeAsync(ann, clubId, bob);
        await channel.WaitForAsync(1);

        (await bob.Client.DeleteAsync($"/players/{bob.PlayerId}/clubs/{clubId}")).EnsureSuccessStatusCode();
        await factory.DisposeAsync();

        var (off, told) = channel.Deliveries.Last();
        Assert.Equal($"Your challenge is off: {When(7, 20, "18:30")}", off.Title);
        Assert.Equal("Someone in it has left the club.", off.Lines[0]);
        Assert.Equal([ann.UserId], UsersOf(told));
    }

    [Fact]
    public async Task The_app_keeps_the_latest_news_of_a_challenge_until_it_is_answered_or_out_of_time()
    {
        await using var factory = new Factory();
        var clubId = await factory.NewClubAsync();
        var manager = await factory.CreateManagerClientAsync(clubId);
        var (ann, bob) = (await MemberAsync(factory, manager, clubId, "Ann"), await MemberAsync(factory, manager, clubId, "Bob"));
        var answered = await ChallengeAsync(ann, clubId, bob);
        await InboxAsync(bob.Client, i => i.Notifications.Count == 1);
        await MoveAsync(ann, answered, 21, "2");
        await InboxAsync(bob.Client, i => i.Notifications is [{ Title: var title }] && title.StartsWith("Your challenge has changed", StringComparison.Ordinal));

        await SaysAsync(bob, answered, "accepted");
        Assert.Empty((await InboxAsync(bob.Client, _ => true)).Notifications);
        await InboxAsync(ann.Client, i => i.Notifications.Count == 1);

        await ChallengeAsync(ann, clubId, bob);
        await InboxAsync(bob.Client, i => i.Notifications.Count == 1);
        factory.Clock.Now = factory.Clock.Now.AddDays(11);
        Assert.Empty((await InboxAsync(bob.Client, _ => true)).Notifications);
        Assert.Single((await InboxAsync(ann.Client, _ => true)).Notifications);
    }

    private static async Task ScoresAsync(Member member, Guid challengeId, int first, int second)
    {
        var before = (await member.Client.GetFromJsonAsync<GetChallengeResponse>($"/challenges/{challengeId}"))!.Challenge.Score?.Version;
        (await member.Client.PutAsJsonAsync(
            $"/challenges/{challengeId}/players/{member.PlayerId}/score",
            new { sets = new[] { new { first, second } }, version = before })).EnsureSuccessStatusCode();
    }

    [Fact]
    public async Task A_challenges_score_asks_the_other_side_and_so_does_a_query()
    {
        var channel = new RecordingChannel();
        await using var factory = new Factory(true, channel);
        var clubId = await factory.NewClubAsync();
        var manager = await factory.CreateManagerClientAsync(clubId);
        var (ann, bob) = (await MemberAsync(factory, manager, clubId, "Ann"), await MemberAsync(factory, manager, clubId, "Bob"));
        var (cat, dan) = (await MemberAsync(factory, manager, clubId, "Cat"), await MemberAsync(factory, manager, clubId, "Dan"));
        var id = await ChallengeAsync(ann, clubId, bob, cat, dan);
        await channel.WaitForAsync(1);
        foreach (var player in new[] { bob, cat, dan })
        {
            await SaysAsync(player, id, "accepted");
        }

        await channel.WaitForAsync(2);
        factory.Clock.Now = factory.Clock.Now.AddDays(10);
        await ScoresAsync(ann, id, 12, 9);
        await channel.WaitForAsync(3);
        await ScoresAsync(cat, id, 10, 10);
        await factory.DisposeAsync();

        var (asked, queried) = (channel.Deliveries.ElementAt(2), channel.Deliveries.ElementAt(3));
        Assert.Equal("Can you confirm your challenge's score?", asked.Message.Title);
        Assert.Contains("Ann & Bob won 12–9", asked.Message.Lines);
        Assert.Equal(new[] { cat.UserId, dan.UserId }.Order(), UsersOf(asked.Recipients).Order());
        Assert.Equal("Your challenge's score has been queried", queried.Message.Title);
        Assert.Contains("Cat has a different score.", queried.Message.Lines);
        Assert.Contains("Level at 10–10", queried.Message.Lines);
        Assert.Equal(new[] { ann.UserId, bob.UserId }.Order(), UsersOf(queried.Recipients).Order());
    }

    [Fact]
    public async Task The_app_asks_about_a_challenges_score_until_it_is_approved()
    {
        await using var factory = new Factory();
        var clubId = await factory.NewClubAsync();
        var manager = await factory.CreateManagerClientAsync(clubId);
        var (ann, bob) = (await MemberAsync(factory, manager, clubId, "Ann"), await MemberAsync(factory, manager, clubId, "Bob"));
        var id = await ChallengeAsync(ann, clubId, bob);
        await SaysAsync(bob, id, "accepted");
        factory.Clock.Now = factory.Clock.Now.AddDays(10);

        await ScoresAsync(ann, id, 12, 9);
        await InboxAsync(
            bob.Client, i => i.Notifications is [{ Title: var title }] && title.StartsWith("Can you confirm", StringComparison.Ordinal));

        factory.Clock.Now = factory.Clock.Now.AddDays(3);
        Assert.Empty((await InboxAsync(bob.Client, _ => true)).Notifications);
    }
}
