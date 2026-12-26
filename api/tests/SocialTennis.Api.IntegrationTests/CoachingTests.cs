using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Clubs.Contracts;
using SocialTennis.Api.Features.Coaching.Contracts;
using SocialTennis.Api.Features.Notifications.Contracts;
using SocialTennis.Api.Jobs;

namespace SocialTennis.Api.IntegrationTests;

public sealed class CoachingTests : PeopleArrangements, IAsyncDisposable
{
    private readonly ClockedTestFactory factory = new();

    public ValueTask DisposeAsync() => factory.DisposeAsync();

    protected override AuthTestFactory Host => factory;

    /// <summary>Where the Club is, at <see cref="ClockedTestFactory.Start"/>: half past midnight.</summary>
    private static readonly DateOnly Today = new(ClockedTestFactory.Start.Year, 7, 11);

    private static object ASession(
        string name = "Junior Aces", DateOnly? on = null, string startTime = "17:00", string endTime = "18:00", int? places = null, string? note = null) =>
        new { name, audience = "Juniors", weekday = Weekdays.Of(on ?? Today).ToString(), startTime, endTime, places, note };

    private static async Task<Guid> SessionAsync(HttpClient manager, Guid clubId, object? session = null)
    {
        var created = await manager.PostAsJsonAsync($"/clubs/{clubId}/coaching/sessions", session ?? ASession());
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        return (await created.Content.ReadFromJsonAsync<CreateCoachingSessionResponse>())!.Id;
    }

    private static string PathOf(Guid clubId, Guid sessionId, DateOnly date) =>
        $"/clubs/{clubId}/coaching/sessions/{sessionId}/weeks/{date:yyyy-MM-dd}";

    private static Task<HttpResponseMessage> SaysAsync(object answer, Person person, Guid clubId, Guid sessionId, DateOnly date) =>
        person.Client.PutAsJsonAsync($"{PathOf(clubId, sessionId, date)}/players/{person.PlayerId}", new { answer });

    private static Task<HttpResponseMessage> InAsync(Person person, Guid clubId, Guid sessionId, DateOnly date) =>
        SaysAsync("In", person, clubId, sessionId, date);

    private static Task<HttpResponseMessage> MaybeAsync(Person person, Guid clubId, Guid sessionId, DateOnly date) =>
        SaysAsync("Maybe", person, clubId, sessionId, date);

    private static Task<HttpResponseMessage> OutAsync(Person person, Guid clubId, Guid sessionId, DateOnly date) =>
        SaysAsync("Out", person, clubId, sessionId, date);

    private static async Task<MemberCoachingSession> SeenAsync(HttpClient client) =>
        Assert.Single(Assert.Single((await client.GetFromJsonAsync<GetMemberCoachingResponse>("/coaching"))!.Clubs).Sessions);

    private static async Task<ManagedCoachingSession> ManagedAsync(HttpClient client, Guid clubId) =>
        Assert.Single((await client.GetFromJsonAsync<GetClubCoachingResponse>($"/clubs/{clubId}/coaching"))!.Sessions);

    private static async Task RefusedAsync(string code, Task<HttpResponseMessage> request)
    {
        var response = await request;
        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        Assert.Equal(code, (await response.Content.ReadFromJsonAsync<ProblemDetails>())!.Type);
    }

    [Fact]
    public async Task Members_see_the_timetable_and_the_coaches_and_only_a_count_of_who_is_in()
    {
        var (clubId, manager) = await ClubAsync();
        var (ann, bob) = (await MemberAsync(manager, clubId, "Ann"), await MemberAsync(manager, clubId, "Bob"));
        Assert.Empty((await ann.Client.GetFromJsonAsync<GetMemberCoachingResponse>("/coaching"))!.Clubs);
        var sessionId = await SessionAsync(manager, clubId, ASession(places: 8, note: " Bring water "));
        (await manager.PostAsJsonAsync($"/clubs/{clubId}/coaching/coaches", new { name = "Coach Kim", email = "kim@example.test", about = "Juniors" }))
            .EnsureSuccessStatusCode();

        Assert.Equal(HttpStatusCode.NoContent, (await InAsync(ann, clubId, sessionId, Today)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await InAsync(ann, clubId, sessionId, Today)).StatusCode);

        var club = Assert.Single((await ann.Client.GetFromJsonAsync<GetMemberCoachingResponse>("/coaching"))!.Clubs);
        var coach = Assert.Single(club.Coaches);
        Assert.Equal(("Coach Kim", "kim@example.test", "Juniors"), (coach.Name, coach.Email, coach.About));
        var seen = Assert.Single(club.Sessions);
        Assert.Equal(("Junior Aces", CoachingAudience.Juniors, 8, "Bring water"), (seen.Name, seen.Audience, seen.Places, seen.Note));
        Assert.Equal([Today, Today.AddDays(7), Today.AddDays(14), Today.AddDays(21)], seen.Weeks.Select(w => w.Date));
        Assert.Equal((1, new YourCoachingReply(ann.PlayerId, SocialAnswer.In)), (seen.Weeks[0].PlayersIn, Assert.Single(seen.Weeks[0].YourReplies)));
        var bobs = (await SeenAsync(bob.Client)).Weeks[0];
        Assert.Equal(1, bobs.PlayersIn);
        Assert.Empty(bobs.YourReplies);
        Assert.Equal(HttpStatusCode.Forbidden, (await bob.Client.GetAsync($"/clubs/{clubId}/coaching")).StatusCode);
        Assert.Equal(["Ann"], (await ManagedAsync(manager, clubId)).Weeks[0].Players.Select(p => p.Name));

        Assert.Equal(HttpStatusCode.NoContent, (await OutAsync(ann, clubId, sessionId, Today)).StatusCode);
        var dropped = (await SeenAsync(ann.Client)).Weeks[0];
        Assert.Equal((0, SocialAnswer.Out), (dropped.PlayersIn, Assert.Single(dropped.YourReplies).Answer));
    }

    [Fact]
    public async Task A_maybe_takes_no_place_and_whoever_changes_from_in_frees_theirs()
    {
        var (clubId, manager) = await ClubAsync();
        var (ann, bob) = (await MemberAsync(manager, clubId, "Ann"), await MemberAsync(manager, clubId, "Bob"));
        var sessionId = await SessionAsync(manager, clubId, ASession(places: 1));
        (await MaybeAsync(ann, clubId, sessionId, Today)).EnsureSuccessStatusCode();
        (await InAsync(bob, clubId, sessionId, Today)).EnsureSuccessStatusCode();

        var full = (await ManagedAsync(manager, clubId)).Weeks[0];
        Assert.Equal(("Bob", "Ann"), (Assert.Single(full.Players).Name, Assert.Single(full.Maybes).Name));
        Assert.Equal(1, (await SeenAsync(ann.Client)).Weeks[0].PlayersIn);
        await RefusedAsync("week-full", InAsync(ann, clubId, sessionId, Today));
        // Said again, and to a full week, neither needs a place.
        (await InAsync(bob, clubId, sessionId, Today)).EnsureSuccessStatusCode();
        (await OutAsync(ann, clubId, sessionId, Today)).EnsureSuccessStatusCode();
        (await MaybeAsync(ann, clubId, sessionId, Today)).EnsureSuccessStatusCode();

        (await MaybeAsync(bob, clubId, sessionId, Today)).EnsureSuccessStatusCode();
        (await InAsync(ann, clubId, sessionId, Today)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.BadRequest, (await SaysAsync(9, ann, clubId, sessionId, Today)).StatusCode);
        Assert.Equal("Ann", Assert.Single((await ManagedAsync(manager, clubId)).Weeks[0].Players).Name);
    }

    [Fact]
    public async Task A_coaching_manager_runs_coaching_and_nothing_else()
    {
        var (clubId, manager) = await ClubAsync();
        var kim = await MemberAsync(manager, clubId, "Kim");
        Assert.Equal(HttpStatusCode.Forbidden, (await kim.Client.PostAsJsonAsync($"/clubs/{clubId}/coaching/sessions", ASession())).StatusCode);

        Assert.Equal(HttpStatusCode.NoContent, (await manager.PutAsync($"/clubs/{clubId}/coaching-managers/{kim.UserId}", null)).StatusCode);

        await SessionAsync(kim.Client, clubId);
        var me = await MeAsync(kim.Client);
        Assert.Equal((false, false, false, true), (me.Manages, me.ManagesClub, me.ManagesSocials, me.ManagesCoaching));
        var club = Assert.Single((await kim.Client.GetFromJsonAsync<GetClubsResponse>("/clubs"))!.Clubs);
        Assert.Equal(
            (false, false, false, true), (club.CanManage, club.CanCreateLeagues, club.CanCreateSocials, club.CanManageCoaching));
        Assert.Equal(HttpStatusCode.Forbidden, (await kim.Client.GetAsync($"/clubs/{clubId}/members")).StatusCode);
        // None of the managers' news is about coaching.
        var switches = (await kim.Client.GetFromJsonAsync<GetNotificationPreferenceResponse>("/notifications/preference"))!;
        Assert.Equal((null, false), (switches.Managing, switches.ManagingPushed));

        Assert.Equal(HttpStatusCode.NoContent, (await manager.DeleteAsync($"/clubs/{clubId}/coaching-managers/{kim.UserId}")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await kim.Client.GetAsync($"/clubs/{clubId}/coaching")).StatusCode);
    }

    [Fact]
    public async Task Of_players_taking_the_last_place_at_once_one_gets_it()
    {
        var (clubId, manager) = await ClubAsync();
        var sessionId = await SessionAsync(manager, clubId, ASession(places: 1));
        var players = new List<Person>();
        foreach (var name in new[] { "Ann", "Bob", "Cat", "Dan" })
        {
            players.Add(await MemberAsync(manager, clubId, name));
        }

        var answers = await Task.WhenAll(players.Select(p => InAsync(p, clubId, sessionId, Today)));

        Assert.Single(answers, a => a.StatusCode == HttpStatusCode.NoContent);
        Assert.Equal(3, answers.Count(a => a.StatusCode == HttpStatusCode.Conflict));
        await RefusedAsync("week-full", InAsync(players[Array.FindIndex(answers, a => a.StatusCode == HttpStatusCode.Conflict)], clubId, sessionId, Today));
        Assert.Single((await ManagedAsync(manager, clubId)).Weeks[0].Players);
    }

    [Fact]
    public async Task A_week_takes_players_until_it_starts_where_the_Club_is_unless_its_off()
    {
        var (clubId, manager) = await ClubAsync();
        var ann = await MemberAsync(manager, clubId, "Ann");
        var bob = await MemberAsync(manager, clubId, "Bob");
        var sessionId = await SessionAsync(manager, clubId);
        (await InAsync(ann, clubId, sessionId, Today)).EnsureSuccessStatusCode();
        var next = Today.AddDays(7);
        Assert.Equal(HttpStatusCode.NoContent, (await manager.PutAsync($"{PathOf(clubId, sessionId, next)}/cancelled", null)).StatusCode);
        await RefusedAsync("session-cancelled", InAsync(ann, clubId, sessionId, next));
        await RefusedAsync("session-cancelled", MaybeAsync(ann, clubId, sessionId, next));
        await RefusedAsync("session-cancelled", OutAsync(ann, clubId, sessionId, next));
        Assert.Equal([false, true, false, false], (await SeenAsync(ann.Client)).Weeks.Select(w => w.Cancelled));
        Assert.Equal(HttpStatusCode.NoContent, (await manager.DeleteAsync($"{PathOf(clubId, sessionId, next)}/cancelled")).StatusCode);
        (await InAsync(ann, clubId, sessionId, next)).EnsureSuccessStatusCode();

        Assert.Equal(HttpStatusCode.NotFound, (await InAsync(ann, clubId, sessionId, Today.AddDays(1))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await InAsync(ann, clubId, sessionId, Today.AddDays(28))).StatusCode);

        // 17:00 in London, on summer time.
        factory.Clock.Now = new DateTimeOffset(Today, new TimeOnly(16, 0), TimeSpan.Zero);
        await RefusedAsync("session-started", InAsync(bob, clubId, sessionId, Today));
        await RefusedAsync("session-started", OutAsync(ann, clubId, sessionId, Today));
        await RefusedAsync("session-started", manager.PutAsync($"{PathOf(clubId, sessionId, Today)}/cancelled", null));
        Assert.Equal((Today, true), ((await SeenAsync(ann.Client)).Weeks[0].Date, (await SeenAsync(ann.Client)).Weeks[0].Started));
        factory.Clock.Now = factory.Clock.Now.AddHours(1);
        Assert.Equal(next, (await SeenAsync(ann.Client)).Weeks[0].Date);
    }

    [Fact]
    public async Task Only_a_member_says_their_own_player_is_in()
    {
        var (clubId, manager) = await ClubAsync();
        var sessionId = await SessionAsync(manager, clubId);
        var ann = await MemberAsync(manager, clubId, "Ann");
        var waiting = await MemberAsync(manager, clubId, "Waiting", approved: false);
        var (elsewhereId, elsewhere) = await ClubAsync();
        var outsider = await MemberAsync(elsewhere, elsewhereId, "Outsider");

        Assert.Equal(HttpStatusCode.NotFound, (await InAsync(ann with { Client = manager }, clubId, sessionId, Today)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await InAsync(waiting, clubId, sessionId, Today)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await InAsync(outsider, clubId, sessionId, Today)).StatusCode);
        // Nor through a Club of their own, for a session that isn't its.
        Assert.Equal(HttpStatusCode.NotFound, (await InAsync(outsider, elsewhereId, sessionId, Today)).StatusCode);
        Assert.Equal(
            HttpStatusCode.NotFound, (await elsewhere.PutAsJsonAsync($"/clubs/{elsewhereId}/coaching/sessions/{sessionId}", ASession())).StatusCode);
    }

    [Fact]
    public async Task Leaving_the_Club_frees_the_place()
    {
        var (clubId, manager) = await ClubAsync();
        var ann = await MemberAsync(manager, clubId, "Ann");
        var bob = await MemberAsync(manager, clubId, "Bob");
        var sessionId = await SessionAsync(manager, clubId, ASession(places: 1));
        (await InAsync(ann, clubId, sessionId, Today)).EnsureSuccessStatusCode();

        (await ann.Client.DeleteAsync($"/players/{ann.PlayerId}/clubs/{clubId}")).EnsureSuccessStatusCode();
        Assert.Empty((await ManagedAsync(manager, clubId)).Weeks[0].Players);
        (await InAsync(bob, clubId, sessionId, Today)).EnsureSuccessStatusCode();

        (await (await factory.AdminClientAsync()).DeleteAsync($"/users/{bob.UserId}")).EnsureSuccessStatusCode();
        Assert.Empty((await ManagedAsync(manager, clubId)).Weeks[0].Players);
    }

    [Fact]
    public async Task A_maybe_keeps_a_session_where_it_is_and_an_out_doesnt()
    {
        var (clubId, manager) = await ClubAsync();
        var ann = await MemberAsync(manager, clubId, "Ann");
        var sessionId = await SessionAsync(manager, clubId);
        var path = $"/clubs/{clubId}/coaching/sessions/{sessionId}";
        (await MaybeAsync(ann, clubId, sessionId, Today)).EnsureSuccessStatusCode();
        await RefusedAsync("coaching-players-in", manager.DeleteAsync(path));

        (await OutAsync(ann, clubId, sessionId, Today)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.NoContent, (await manager.DeleteAsync(path)).StatusCode);
    }

    [Fact]
    public async Task A_session_with_players_in_changes_its_time_but_not_its_day_and_stays_until_its_weeks_are_off()
    {
        var (clubId, manager) = await ClubAsync();
        var ann = await MemberAsync(manager, clubId, "Ann");
        var sessionId = await SessionAsync(manager, clubId);
        var path = $"/clubs/{clubId}/coaching/sessions/{sessionId}";
        (await InAsync(ann, clubId, sessionId, Today)).EnsureSuccessStatusCode();

        Assert.Equal(HttpStatusCode.NoContent, (await manager.PutAsJsonAsync(path, ASession(startTime: "17:30", endTime: "18:30"))).StatusCode);
        Assert.Equal(new TimeOnly(17, 30), (await SeenAsync(ann.Client)).StartTime);
        await RefusedAsync("coaching-players-in", manager.PutAsJsonAsync(path, ASession(on: Today.AddDays(1))));
        await RefusedAsync("coaching-players-in", manager.DeleteAsync(path));

        (await manager.PutAsync($"{PathOf(clubId, sessionId, Today)}/cancelled", null)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.NoContent, (await manager.PutAsJsonAsync(path, ASession(on: Today.AddDays(1)))).StatusCode);
        Assert.Equal(Today.AddDays(1), (await SeenAsync(ann.Client)).Weeks[0].Date);
        Assert.Equal(HttpStatusCode.NoContent, (await manager.DeleteAsync(path)).StatusCode);
        Assert.Empty((await ann.Client.GetFromJsonAsync<GetMemberCoachingResponse>("/coaching"))!.Clubs);
        Assert.Equal(HttpStatusCode.NoContent, (await manager.DeleteAsync(path)).StatusCode);
    }

    [Fact]
    public async Task While_a_week_is_held_its_players_dont_keep_the_session_from_going()
    {
        var (clubId, manager) = await ClubAsync();
        var ann = await MemberAsync(manager, clubId, "Ann");
        var sessionId = await SessionAsync(manager, clubId);
        (await InAsync(ann, clubId, sessionId, Today)).EnsureSuccessStatusCode();

        factory.Clock.Now = new DateTimeOffset(Today, new TimeOnly(16, 30), TimeSpan.Zero);

        Assert.Equal(HttpStatusCode.NoContent, (await manager.DeleteAsync($"/clubs/{clubId}/coaching/sessions/{sessionId}")).StatusCode);
    }

    [Fact]
    public async Task A_week_and_a_session_taken_off_are_kept_for_30_days()
    {
        var (clubId, manager) = await ClubAsync();
        var ann = await MemberAsync(manager, clubId, "Ann");
        var sessionId = await SessionAsync(manager, clubId);
        var removedId = await SessionAsync(manager, clubId, ASession(name: "Old Aces"));
        (await InAsync(ann, clubId, sessionId, Today)).EnsureSuccessStatusCode();
        (await manager.DeleteAsync($"/clubs/{clubId}/coaching/sessions/{removedId}")).EnsureSuccessStatusCode();

        async Task<(int Replies, int Sessions)> KeptAfterAsync(int days)
        {
            factory.Clock.Now = ClockedTestFactory.Start.AddDays(days);
            Assert.Equal(JobRunner.Succeeded, await JobRunner.RunAsync(factory.Services, "purge-inactive-accounts", CancellationToken.None));
            await using var scope = factory.Services.CreateAsyncScope();
            var db = scope.ServiceProvider.GetRequiredService<TennisDbContext>();
            return (
                await db.CoachingReplies.CountAsync(r => r.SessionId == sessionId),
                await db.CoachingSessions.CountAsync(s => s.ClubId == clubId));
        }

        Assert.Equal((1, 2), await KeptAfterAsync(CoachingWeek.DaysKept));
        Assert.Equal((0, 1), await KeptAfterAsync(CoachingWeek.DaysKept + 2));
    }

    [Fact]
    public async Task What_isnt_right_is_refused_by_field()
    {
        var (clubId, manager) = await ClubAsync();

        async Task<IEnumerable<string>> WrongAsync(string path, object body)
        {
            var response = await manager.PostAsJsonAsync($"/clubs/{clubId}/coaching/{path}", body);
            Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
            return (await response.Content.ReadFromJsonAsync<ValidationProblemDetails>())!.Errors.Keys.Order();
        }

        Assert.Equal(["endTime", "name", "places"], await WrongAsync("sessions", ASession(name: " ", startTime: "18:00", endTime: "17:00", places: 0)));
        Assert.Equal(["email", "name"], await WrongAsync("coaches", new { name = "", email = "kim" }));
        Assert.Equal(["about"], await WrongAsync("coaches", new { name = "Kim", email = "kim@example.com", about = new string('a', Coach.AboutMaxLength + 1) }));
        Assert.Equal(["about"], await WrongAsync("coaches", new { name = "Kim", email = "kim@example.com", about = "Hi\u0007" }));
    }

    [Fact]
    public async Task A_line_break_counts_once_however_its_sent_and_a_pasted_tab_becomes_a_space()
    {
        var (clubId, manager) = await ClubAsync();
        var line = new string('a', (Coach.AboutMaxLength / 2) - 2);

        var added = await manager.PostAsJsonAsync(
            $"/clubs/{clubId}/coaching/coaches", new { name = "Kim", email = "kim@example.com", about = $"{line}\r\n{line}\tbc" });

        Assert.Equal(HttpStatusCode.Created, added.StatusCode);
        var coach = Assert.Single((await manager.GetFromJsonAsync<GetClubCoachingResponse>($"/clubs/{clubId}/coaching"))!.Coaches);
        Assert.Equal($"{line}\n{line} bc", coach.About);
    }

    [Fact]
    public async Task A_coachs_details_change_and_go()
    {
        var (clubId, manager) = await ClubAsync();
        var ann = await MemberAsync(manager, clubId, "Ann");
        var added = await manager.PostAsJsonAsync($"/clubs/{clubId}/coaching/coaches", new { name = "Coach Kim", email = "kim@example.test" });
        var path = $"/clubs/{clubId}/coaching/coaches/{(await added.Content.ReadFromJsonAsync<AddCoachResponse>())!.Id}";

        (await manager.PutAsJsonAsync(path, new { name = "Coach Lee", email = "lee@example.test", about = "Adults" })).EnsureSuccessStatusCode();
        var coach = Assert.Single(Assert.Single((await ann.Client.GetFromJsonAsync<GetMemberCoachingResponse>("/coaching"))!.Clubs).Coaches);
        Assert.Equal(("Coach Lee", "lee@example.test", "Adults"), (coach.Name, coach.Email, coach.About));

        Assert.Equal(HttpStatusCode.NoContent, (await manager.DeleteAsync(path)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await manager.PutAsJsonAsync(path, new { name = "Coach Lee", email = "lee@example.test" })).StatusCode);
    }
}
