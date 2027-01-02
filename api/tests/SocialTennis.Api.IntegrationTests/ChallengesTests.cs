using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Challenges.Contracts;
using SocialTennis.Api.Features.Players.Contracts;
using SocialTennis.Api.Jobs;

namespace SocialTennis.Api.IntegrationTests;

public sealed partial class ChallengesTests : PeopleArrangements, IAsyncDisposable
{
    private readonly ClockedTestFactory factory = new();

    public ValueTask DisposeAsync() => factory.DisposeAsync();

    protected override AuthTestFactory Host => factory;

    /// <summary>Where the Club is, at <see cref="ClockedTestFactory.Start"/>: half past midnight, and still yesterday in UTC.</summary>
    private static readonly DateOnly Today = new(ClockedTestFactory.Start.Year, 7, 11);

    private static readonly object OneSet = new { gamesPerSet = 6, setsPerGame = 1, matchTiebreakDecider = false };

    private static object Singles(
        Person opponent, DateOnly? date = null, string kind = "Friendly", string? startTime = null, string? court = null, object? scoreFormat = null) =>
        new { kind, opponentIds = new[] { opponent.PlayerId }, date = date ?? Today, startTime, court, scoreFormat };

    private static object Doubles(Person partner, Person first, Person second) =>
        new { kind = "Private", partnerId = partner.PlayerId, opponentIds = new[] { first.PlayerId, second.PlayerId }, date = Today };

    private static Task<HttpResponseMessage> MakeAsync(Person by, Guid clubId, object challenge) =>
        by.Client.PostAsJsonAsync($"/clubs/{clubId}/players/{by.PlayerId}/challenges", challenge);

    private static async Task<Guid> MadeAsync(Person by, Guid clubId, object challenge)
    {
        var made = await MakeAsync(by, clubId, challenge);
        Assert.Equal(HttpStatusCode.Created, made.StatusCode);
        var id = (await made.Content.ReadFromJsonAsync<CreateChallengeResponse>())!.Id;
        Assert.Equal($"/challenges/{id}", made.Headers.Location?.ToString());
        return id;
    }

    private static Task<HttpResponseMessage> PutAsync(Person person, Guid id, string what) =>
        person.Client.PutAsync($"/challenges/{id}/players/{person.PlayerId}/{what}", null);

    private static async Task DoneAsync(Person person, Guid id, string what) =>
        Assert.Equal(HttpStatusCode.NoContent, (await PutAsync(person, id, what)).StatusCode);

    private static Task<HttpResponseMessage> ArrangeAsync(Person person, Guid id, DateOnly date, string? startTime = null, string? court = null) =>
        person.Client.PutAsJsonAsync($"/challenges/{id}/players/{person.PlayerId}/date", new { date, startTime, court });

    private static async Task<ChallengeView> SeenAsync(Person person, Guid id) =>
        (await person.Client.GetFromJsonAsync<GetChallengeResponse>($"/challenges/{id}"))!.Challenge;

    private static async Task<IEnumerable<Guid>> ListedAsync(Person person) =>
        (await person.Client.GetFromJsonAsync<GetPlayerChallengesResponse>($"/players/{person.PlayerId}/challenges"))!.Challenges.Select(c => c.Id);

    private static async Task<HttpStatusCode> StatusAsync(HttpClient client, string path) => (await client.GetAsync(path)).StatusCode;

    private async Task<Person> SecondPlayerAsync(Person holder, Guid clubId, string name)
    {
        var playerId = await NewPlayerAsync(holder.Client, name);
        (await Host.AskToJoinAsync(holder.Client, clubId, playerId)).EnsureSuccessStatusCode();
        return holder with { PlayerId = playerId };
    }

    private async Task<bool> IsKeptAsync(Guid id)
    {
        await using var scope = factory.Services.CreateAsyncScope();
        return await scope.ServiceProvider.GetRequiredService<TennisDbContext>().Challenges.AnyAsync(c => c.Id == id);
    }

    private async Task PurgeAsync() =>
        Assert.Equal(JobRunner.Succeeded, await JobRunner.RunAsync(factory.Services, "purge-inactive-accounts", CancellationToken.None));

    private static async Task InvalidAsync(string field, string code, Task<HttpResponseMessage> request)
    {
        var response = await request;
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = (await response.Content.ReadFromJsonAsync<ValidationProblemDetails>())!;
        Assert.Contains(field, problem.Errors.Keys);
        Assert.Contains($"\"{code}\"", problem.Extensions["codes"]!.ToString());
    }

    [Fact]
    public async Task A_singles_challenge_is_on_once_the_opponent_says_yes_and_only_its_players_see_it()
    {
        var (clubId, manager) = await ClubAsync();
        var (ann, bob, cat) = (await MemberAsync(manager, clubId, "Ann"), await MemberAsync(manager, clubId, "Bob"), await MemberAsync(manager, clubId, "Cat"));
        var admin = await Host.AdminClientAsync();

        var id = await MadeAsync(ann, clubId, Singles(bob, Today.AddDays(2), startTime: "18:30", court: " 6 - astro ", scoreFormat: OneSet));

        var waiting = await SeenAsync(bob, id);
        Assert.Equal((ChallengeState.Waiting, ChallengeKind.Friendly, Today.AddDays(2), new TimeOnly(18, 30), "6 - astro"),
            (waiting.State, waiting.Kind, waiting.Date, waiting.StartTime!.Value, waiting.Court));
        Assert.Equal(new ScoreFormat(6, 1, false), waiting.ScoreFormat);
        Assert.Equal(
            [("Ann", 1, true, false), ("Bob", 2, false, true)],
            waiting.Players.Select(p => (p.Name, p.Side, p.HasAccepted, p.IsYours)));
        Assert.Equal([id], await ListedAsync(bob));

        await DoneAsync(bob, id, "accepted");
        await DoneAsync(bob, id, "accepted");

        Assert.Equal(ChallengeState.On, (await SeenAsync(ann, id)).State);
        foreach (var other in new[] { cat.Client, manager, admin })
        {
            Assert.Equal(HttpStatusCode.NotFound, await StatusAsync(other, $"/challenges/{id}"));
        }

        Assert.Equal(HttpStatusCode.NotFound, await StatusAsync(cat.Client, $"/players/{ann.PlayerId}/challenges"));
        foreach (var what in new[] { "accepted", "declined", "cancelled" })
        {
            Assert.Equal(HttpStatusCode.NotFound, (await PutAsync(cat, id, what)).StatusCode);
            Assert.Equal(HttpStatusCode.NotFound, (await PutAsync(cat with { PlayerId = bob.PlayerId }, id, what)).StatusCode);
        }

        Assert.Equal(HttpStatusCode.NotFound, (await ArrangeAsync(cat, id, Today)).StatusCode);
        Assert.Equal(ChallengeState.On, (await SeenAsync(ann, id)).State);
    }

    [Fact]
    public async Task A_doubles_challenge_waits_for_everyone_and_a_parent_answers_for_both_of_theirs()
    {
        var (clubId, manager) = await ClubAsync();
        var (ann, bob, cat) = (await MemberAsync(manager, clubId, "Ann"), await MemberAsync(manager, clubId, "Bob"), await MemberAsync(manager, clubId, "Cat"));
        var dan = await SecondPlayerAsync(cat, clubId, "Dan");

        var id = await MadeAsync(ann, clubId, Doubles(bob, cat, dan));
        var made = await SeenAsync(ann, id);
        Assert.Null(made.ScoreFormat);
        Assert.Equal([("Ann", 1), ("Bob", 1), ("Cat", 2), ("Dan", 2)], made.Players.Select(p => (p.Name, p.Side)));

        await DoneAsync(cat, id, "accepted");
        var oneLeft = await SeenAsync(ann, id);
        Assert.Equal(ChallengeState.Waiting, oneLeft.State);
        Assert.Equal(["Bob"], oneLeft.Players.Where(p => !p.HasAccepted).Select(p => p.Name));

        await DoneAsync(bob, id, "accepted");
        Assert.Equal(ChallengeState.On, (await SeenAsync(ann, id)).State);

        // Made by the parent, with their own child in it: only the other side is left to say.
        var own = await MadeAsync(cat, clubId, Doubles(dan, ann, bob));
        Assert.Equal(["Ann", "Bob"], (await SeenAsync(cat, own)).Players.Where(p => !p.HasAccepted).Select(p => p.Name));
    }

    [Fact]
    public async Task Answers_at_the_same_moment_put_it_on()
    {
        var (clubId, manager) = await ClubAsync();
        var people = new List<Person>();
        foreach (var name in new[] { "Ann", "Bob", "Cat", "Dan" })
        {
            people.Add(await MemberAsync(manager, clubId, name));
        }

        for (var round = 0; round < 5; round++)
        {
            var id = await MadeAsync(people[0], clubId, Doubles(people[1], people[2], people[3]));
            await Task.WhenAll(people.Skip(1).Select(p => DoneAsync(p, id, "accepted")));
            Assert.Equal(ChallengeState.On, (await SeenAsync(people[0], id)).State);
        }
    }

    [Fact]
    public async Task Only_members_can_be_named_each_once()
    {
        var (clubId, manager) = await ClubAsync();
        var (ann, bob) = (await MemberAsync(manager, clubId, "Ann"), await MemberAsync(manager, clubId, "Bob"));
        var asking = await MemberAsync(manager, clubId, "Asking", approved: false);
        var (otherClubId, otherManager) = await ClubAsync();
        var elsewhere = await MemberAsync(otherManager, otherClubId, "Elsewhere");
        var unclaimed = bob with { PlayerId = await UnclaimedAsync(clubId) };
        var nobody = bob with { PlayerId = Guid.NewGuid() };

        foreach (var opponent in new[] { asking, elsewhere, unclaimed, nobody })
        {
            Assert.Equal("not-a-club-member", await ConflictTypeAsync(await MakeAsync(ann, clubId, Singles(opponent))));
        }

        Assert.Equal("same-player-twice", await ConflictTypeAsync(await MakeAsync(ann, clubId, Singles(ann))));
        Assert.Equal("same-player-twice", await ConflictTypeAsync(await MakeAsync(ann, clubId, Doubles(bob, bob, ann))));
        Assert.Equal(HttpStatusCode.NotFound, (await MakeAsync(asking, clubId, Singles(ann))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await MakeAsync(ann with { PlayerId = bob.PlayerId }, clubId, Singles(ann))).StatusCode);
        Assert.Empty(await ListedAsync(ann));
    }

    private async Task<Guid> UnclaimedAsync(Guid clubId)
    {
        await using var scope = factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<TennisDbContext>();
        var player = new Player { Id = Guid.NewGuid(), Name = "Una", CreatedAt = ClockedTestFactory.Start };
        db.Players.Add(player);
        db.ClubMemberships.Add(new ClubMembership
        {
            ClubId = clubId,
            PlayerId = player.Id,
            Status = ClubMembershipStatus.Unclaimed,
            RequestedAt = ClockedTestFactory.Start,
        });
        await db.SaveChangesAsync();
        return player.Id;
    }

    [Fact]
    public async Task What_it_says_is_checked()
    {
        var (clubId, manager) = await ClubAsync();
        var (ann, bob) = (await MemberAsync(manager, clubId, "Ann"), await MemberAsync(manager, clubId, "Bob"));
        var id = await MadeAsync(ann, clubId, Singles(bob, Today.AddDays(Challenge.DaysAhead)));

        await InvalidAsync("date", "date-gone", MakeAsync(ann, clubId, Singles(bob, Today.AddDays(-1))));
        await InvalidAsync("date", "date-too-far-ahead", MakeAsync(ann, clubId, Singles(bob, Today.AddDays(Challenge.DaysAhead + 1))));
        await InvalidAsync("date", "date-gone", ArrangeAsync(ann, id, Today.AddDays(-1)));
        await InvalidAsync("startTime", "invalid", MakeAsync(ann, clubId, Singles(bob, startTime: "18:30:30")));
        await InvalidAsync("court", "text-too-long", ArrangeAsync(ann, id, Today, court: new string('a', Game.CourtMaxLength + 1)));
        await InvalidAsync("scoreFormat.gamesPerSet", "invalid",
            MakeAsync(ann, clubId, Singles(bob, scoreFormat: new { gamesPerSet = 7, setsPerGame = 1, matchTiebreakDecider = false })));
        await InvalidAsync("opponentIds", "invalid",
            MakeAsync(ann, clubId, new { kind = "Friendly", opponentIds = new[] { bob.PlayerId, ann.PlayerId }, date = Today }));
        await InvalidAsync("opponentIds", "invalid",
            MakeAsync(ann, clubId, new { kind = "Friendly", partnerId = bob.PlayerId, opponentIds = new[] { ann.PlayerId }, date = Today }));
    }

    [Fact]
    public async Task A_player_makes_ten_at_most_still_to_come()
    {
        var (clubId, manager) = await ClubAsync();
        var (ann, bob) = (await MemberAsync(manager, clubId, "Ann"), await MemberAsync(manager, clubId, "Bob"));
        var last = Guid.Empty;
        for (var made = 0; made < Challenge.MaxToCome; made++)
        {
            last = await MadeAsync(ann, clubId, Singles(bob));
        }

        Assert.Equal("too-many-challenges", await ConflictTypeAsync(await MakeAsync(ann, clubId, Singles(bob))));
        // Theirs alone: those they're named in don't count.
        await MadeAsync(bob, clubId, Singles(ann));
        await DoneAsync(bob, last, "declined");
        await MadeAsync(ann, clubId, Singles(bob));
        factory.Clock.Now = ClockedTestFactory.Start.AddDays(1);
        await MadeAsync(ann, clubId, Singles(bob, Today.AddDays(1)));
    }

    [Fact]
    public async Task One_still_unanswered_ends_the_day_after_its_date_where_the_club_is()
    {
        var (clubId, manager) = await ClubAsync();
        var (ann, bob) = (await MemberAsync(manager, clubId, "Ann"), await MemberAsync(manager, clubId, "Bob"));
        var (unanswered, on) = (await MadeAsync(ann, clubId, Singles(bob)), await MadeAsync(ann, clubId, Singles(bob)));
        await DoneAsync(bob, on, "accepted");

        // 23:59 where the Club is, then midnight: still the same day in UTC.
        factory.Clock.Now = new DateTimeOffset(Today, new TimeOnly(22, 59), TimeSpan.Zero);
        Assert.Equal(ChallengeState.Waiting, (await SeenAsync(bob, unanswered)).State);
        factory.Clock.Now = factory.Clock.Now.AddMinutes(1);

        Assert.Equal(ChallengeState.Expired, (await SeenAsync(bob, unanswered)).State);
        Assert.Equal(ChallengeState.On, (await SeenAsync(bob, on)).State);
        Assert.Equal([on], await ListedAsync(bob));
        foreach (var what in new[] { "accepted", "declined", "cancelled" })
        {
            Assert.Equal("challenge-over", await ConflictTypeAsync(await PutAsync(bob, unanswered, what)));
        }

        Assert.Equal("challenge-over", await ConflictTypeAsync(await ArrangeAsync(ann, unanswered, Today.AddDays(1))));
        Assert.Equal("challenge-over", await ConflictTypeAsync(await ArrangeAsync(ann, on, Today.AddDays(1))));
    }

    [Fact]
    public async Task One_no_ends_it_and_whoever_said_yes_cancels_instead()
    {
        var (clubId, manager) = await ClubAsync();
        var (ann, bob) = (await MemberAsync(manager, clubId, "Ann"), await MemberAsync(manager, clubId, "Bob"));
        var id = await MadeAsync(ann, clubId, Singles(bob));

        Assert.Equal("challenge-accepted", await ConflictTypeAsync(await PutAsync(ann, id, "declined")));
        await DoneAsync(bob, id, "declined");
        await DoneAsync(bob, id, "declined");

        var seen = await SeenAsync(ann, id);
        Assert.Equal((ChallengeState.Declined, bob.PlayerId), (seen.State, seen.EndedById));
        Assert.Empty(await ListedAsync(ann));
        Assert.Equal("challenge-over", await ConflictTypeAsync(await PutAsync(bob, id, "accepted")));
        Assert.Equal("challenge-over", await ConflictTypeAsync(await PutAsync(ann, id, "cancelled")));
    }

    [Fact]
    public async Task Any_of_its_players_moves_or_cancels_it_and_nobody_answers_again()
    {
        var (clubId, manager) = await ClubAsync();
        var (ann, bob) = (await MemberAsync(manager, clubId, "Ann"), await MemberAsync(manager, clubId, "Bob"));
        var id = await MadeAsync(ann, clubId, Singles(bob));
        await DoneAsync(bob, id, "accepted");

        Assert.Equal(HttpStatusCode.NoContent, (await ArrangeAsync(bob, id, Today.AddDays(3), "10:00", "2")).StatusCode);
        var moved = await SeenAsync(ann, id);
        Assert.Equal((ChallengeState.On, Today.AddDays(3), new TimeOnly(10, 0), "2"), (moved.State, moved.Date, moved.StartTime!.Value, moved.Court));

        await DoneAsync(bob, id, "cancelled");
        await DoneAsync(ann, id, "cancelled");
        var over = await SeenAsync(ann, id);
        Assert.Equal((ChallengeState.Cancelled, bob.PlayerId), (over.State, over.EndedById));
        Assert.Equal("challenge-over", await ConflictTypeAsync(await ArrangeAsync(ann, id, Today)));
    }

    [Fact]
    public async Task Leaving_the_club_being_removed_or_a_deleted_account_cancels_what_is_still_to_play()
    {
        var (clubId, manager) = await ClubAsync();
        var ann = await MemberAsync(manager, clubId, "Ann");
        var (leaver, removed, deleted) = (
            await MemberAsync(manager, clubId, "Lee"), await MemberAsync(manager, clubId, "Rem"), await MemberAsync(manager, clubId, "Del"));
        var ids = new List<Guid>();
        foreach (var person in new[] { leaver, removed, deleted })
        {
            ids.Add(await MadeAsync(ann, clubId, Singles(person)));
        }

        await DoneAsync(leaver, ids[0], "accepted");
        var bob = await MemberAsync(manager, clubId, "Bob");
        var untouched = await MadeAsync(ann, clubId, Singles(bob));
        var declined = await MadeAsync(ann, clubId, Singles(leaver));
        await DoneAsync(leaver, declined, "declined");

        (await leaver.Client.DeleteAsync($"/players/{leaver.PlayerId}/clubs/{clubId}")).EnsureSuccessStatusCode();
        (await manager.DeleteAsync($"/clubs/{clubId}/members/{removed.PlayerId}")).EnsureSuccessStatusCode();
        (await (await Host.AdminClientAsync()).DeleteAsync($"/users/{deleted.UserId}")).EnsureSuccessStatusCode();

        foreach (var id in ids)
        {
            var seen = await SeenAsync(ann, id);
            Assert.Equal((ChallengeState.Cancelled, (Guid?)null), (seen.State, seen.EndedById));
        }

        Assert.Equal(ChallengeState.Declined, (await SeenAsync(ann, declined)).State);
        Assert.Equal([untouched], await ListedAsync(ann));
        Assert.Equal(HttpStatusCode.NotFound, await StatusAsync(leaver.Client, $"/challenges/{ids[0]}"));
    }

    [Fact]
    public async Task Once_its_date_has_passed_a_challenge_stays_as_it_was()
    {
        var (clubId, manager) = await ClubAsync();
        var (ann, leaver) = (await MemberAsync(manager, clubId, "Ann"), await MemberAsync(manager, clubId, "Lee"));
        var played = await MadeAsync(ann, clubId, Singles(leaver));
        await DoneAsync(leaver, played, "accepted");
        factory.Clock.Now = ClockedTestFactory.Start.AddDays(2);

        (await leaver.Client.DeleteAsync($"/players/{leaver.PlayerId}/clubs/{clubId}")).EnsureSuccessStatusCode();

        Assert.Equal("challenge-over", await ConflictTypeAsync(await ArrangeAsync(ann, played, Today.AddDays(5))));
        Assert.Equal("challenge-over", await ConflictTypeAsync(await PutAsync(ann, played, "cancelled")));
        Assert.Equal((ChallengeState.On, Today), ((await SeenAsync(ann, played)).State, (await SeenAsync(ann, played)).Date));
    }

    [Fact]
    public async Task Members_find_each_other_by_name_with_levels_and_no_email()
    {
        var (clubId, manager) = await ClubAsync();
        var ann = await MemberAsync(manager, clubId, "Ann");
        await MemberAsync(manager, clubId, "Bob", level: 3);
        await MemberAsync(manager, clubId, "Bobbie");
        await MemberAsync(manager, clubId, "Bobby Asking", approved: false);
        await UnclaimedAsync(clubId);
        var path = $"/clubs/{clubId}/players/{ann.PlayerId}/challenge-candidates";

        var all = (await ann.Client.GetFromJsonAsync<GetChallengeCandidatesResponse>(path))!;
        Assert.Equal([("Bob", 3), ("Bobbie", null)], all.Candidates.Select(c => (c.Name, c.Level)));
        Assert.Equal((Today, Today.AddDays(Challenge.DaysAhead)), (all.Today, all.LastDay));
        Assert.DoesNotContain("@", await ann.Client.GetStringAsync(path));

        var paged = (await ann.Client.GetFromJsonAsync<GetChallengeCandidatesResponse>($"{path}?q=bob&offset=1&limit=1"))!;
        Assert.Equal((2, "Bobbie"), (paged.Page.Total, Assert.Single(paged.Candidates).Name));

        await MemberAsync(manager, clubId, "Abob");
        await MemberAsync(manager, clubId, "Bob");
        var named = (await ann.Client.GetFromJsonAsync<GetChallengeCandidatesResponse>($"{path}?q=bob&limit=3"))!;
        Assert.Equal(["Bob", "Bob", "Abob"], named.Candidates.Select(c => c.Name));

        var outsider = await Host.CreateSignedInClientAsync();
        Assert.Equal(HttpStatusCode.NotFound, await StatusAsync(outsider, path));
        Assert.Equal(HttpStatusCode.NotFound, await StatusAsync(manager, path));
        Assert.Equal(HttpStatusCode.BadRequest, await StatusAsync(ann.Client, $"{path}?limit=51"));
    }

    [Fact]
    public async Task The_nightly_job_deletes_one_thirty_days_after_it_ended_or_its_date()
    {
        var (clubId, manager) = await ClubAsync();
        var (ann, bob) = (await MemberAsync(manager, clubId, "Ann"), await MemberAsync(manager, clubId, "Bob"));
        var last = Today.AddDays(Challenge.DaysAhead);
        var (declined, unanswered, later) = (
            await MadeAsync(ann, clubId, Singles(bob, last)), await MadeAsync(ann, clubId, Singles(bob)), await MadeAsync(ann, clubId, Singles(bob, last)));
        await DoneAsync(bob, declined, "declined");

        factory.Clock.Now = ClockedTestFactory.Start.AddDays(Challenge.DaysKept);
        await PurgeAsync();
        Assert.True(await IsKeptAsync(declined) && await IsKeptAsync(unanswered));

        factory.Clock.Now = ClockedTestFactory.Start.AddDays(Challenge.DaysKept + 2);
        await PurgeAsync();
        Assert.False(await IsKeptAsync(declined) || await IsKeptAsync(unanswered));
        Assert.True(await IsKeptAsync(later));
    }
}
