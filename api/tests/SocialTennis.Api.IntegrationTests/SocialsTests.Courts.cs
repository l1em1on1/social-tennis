using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Clubs.Contracts;
using SocialTennis.Api.Features.Socials.Contracts;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// Club courts: a Club's Managers list its courts, and close one for some days or until further notice; a Social picks
/// its usual courts from them, and a week its own; the draw's courts are the week's, by number; and a closure changes no
/// week, draw or pick, but tells the weeks' managers.
/// </summary>
public partial class SocialsTests
{
    private static async Task<HttpResponseMessage> AddCourtAsync(HttpClient client, Guid clubId, int number, string surface = "Astro", bool lights = false) =>
        await client.PostAsJsonAsync($"/clubs/{clubId}/courts", new { number, surface, lights });

    private static async Task<HttpResponseMessage> ChangeCourtAsync(
        HttpClient client, Guid clubId, Guid courtId, int number, string surface = "Astro", bool lights = false) =>
        await client.PutAsJsonAsync($"/clubs/{clubId}/courts/{courtId}", new { number, surface, lights });

    private static async Task<HttpResponseMessage> CloseCourtAsync(HttpClient client, Guid clubId, Guid courtId, DateOnly firstDay, DateOnly? lastDay) =>
        await client.PostAsJsonAsync($"/clubs/{clubId}/courts/{courtId}/closures", new { firstDay, lastDay });

    /// <summary>Closes one of the Club's courts, by number, for these days: the closure's id.</summary>
    private static async Task<Guid> ClosedAsync(HttpClient manager, Guid clubId, int number, DateOnly firstDay, DateOnly? lastDay)
    {
        var court = (await CourtIdsAsync(manager, clubId, number))[0];
        var response = await CloseCourtAsync(manager, clubId, court, firstDay, lastDay);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<AddCourtClosureResponse>())!.Id;
    }

    private static int[] Numbers(IEnumerable<SocialCourt> courts) => [.. courts.Select(c => c.Number)];

    /// <summary>The Social as the Club's list of Socials gives it to the caller.</summary>
    private static async Task<ClubSocial> ClubSocialAsync(HttpClient client, Guid clubId, Guid socialId) =>
        (await client.GetFromJsonAsync<GetClubSocialsResponse>($"/clubs/{clubId}/socials"))!.Socials.Single(s => s.Id == socialId);

    /// <summary>A court's closures as the caller sees them, by their days.</summary>
    private static async Task<(DateOnly, DateOnly?)[]> ClosuresOfAsync(HttpClient client, Guid clubId, int number) =>
        [.. (await CourtsOfAsync(client, clubId)).Single(c => c.Number == number).Closures.Select(c => (c.FirstDay, c.LastDay))];

    /// <summary>A week's closed courts, as "2: 11 July–18 July", or "2: 11 July–" until further notice.</summary>
    private static string[] ClosedIn(IEnumerable<SocialCourt> courts) =>
        [.. courts.Where(c => c.Closure is not null).Select(c => $"{c.Number}: {c.Closure!.FirstDay:d MMMM}–{c.Closure.LastDay:d MMMM}")];

    [Fact]
    public async Task A_Clubs_manager_adds_and_changes_its_courts_and_its_members_see_them()
    {
        var (clubId, manager) = await ClubAsync();
        var courts = await CourtsOfAsync(manager, clubId);
        Assert.Equal(Enumerable.Range(1, ClubCourts), courts.Select(c => c.Number));
        Assert.Equal((CourtSurface.Astro, false), (courts[0].Surface, courts[0].Lights));
        Assert.Equal((CourtSurface.Acrylic, true), (courts[1].Surface, courts[1].Lights));

        var added = await AddCourtAsync(manager, clubId, 12, "Acrylic", lights: true);
        Assert.Equal(HttpStatusCode.Created, added.StatusCode);
        var id = (await added.Content.ReadFromJsonAsync<AddClubCourtResponse>())!.Id;
        Assert.Equal((12, CourtSurface.Acrylic, true), (await CourtsOfAsync(manager, clubId)).Where(c => c.Id == id).Select(c => (c.Number, c.Surface, c.Lights)).Single());

        // Two can't share a number, added or changed.
        var taken = await AddCourtAsync(manager, clubId, 12);
        Assert.Equal((HttpStatusCode.Conflict, "court-number-taken"), (taken.StatusCode, await ProblemTypeAsync(taken)));
        taken = await ChangeCourtAsync(manager, clubId, id, 3);
        Assert.Equal((HttpStatusCode.Conflict, "court-number-taken"), (taken.StatusCode, await ProblemTypeAsync(taken)));

        // Changed: courts are listed by number.
        Assert.Equal(HttpStatusCode.NoContent, (await ChangeCourtAsync(manager, clubId, id, 10, "Astro", lights: false)).StatusCode);
        Assert.Equal((10, CourtSurface.Astro, false), (await CourtsOfAsync(manager, clubId)).Where(c => c.Id == id).Select(c => (c.Number, c.Surface, c.Lights)).Single());
        Assert.Equal([1, 2, 3, 4, 5, 6, 7, 8, 10], (await CourtsOfAsync(manager, clubId)).Select(c => c.Number));

        Assert.Equal(["number"], await ErrorKeysAsync(await AddCourtAsync(manager, clubId, 0)));
        Assert.Equal(["number"], await ErrorKeysAsync(await AddCourtAsync(manager, clubId, 100)));
        Assert.Equal(["number"], await ErrorKeysAsync(await ChangeCourtAsync(manager, clubId, id, 100)));
        Assert.Equal(["surface"], await ErrorKeysAsync(await manager.PostAsJsonAsync($"/clubs/{clubId}/courts", new { number = 20, surface = 9, lights = false })));

        // A member and a Social manager see them, and change nothing; nor does another Club's manager, who doesn't see them.
        var member = await MemberAsync(manager, clubId, "Mo Member");
        var sam = await SocialManagerAsync(manager, clubId, "Sam Social");
        var (elsewhereId, elsewhere) = await ClubAsync();
        foreach (var (client, sees, changes) in new[]
                 {
                     (member.Client, HttpStatusCode.OK, HttpStatusCode.Forbidden),
                     (sam.Client, HttpStatusCode.OK, HttpStatusCode.Forbidden),
                     (elsewhere, HttpStatusCode.NotFound, HttpStatusCode.NotFound),
                 })
        {
            Assert.Equal(sees, (await client.GetAsync($"/clubs/{clubId}/courts")).StatusCode);
            Assert.Equal(changes, (await AddCourtAsync(client, clubId, 11)).StatusCode);
            Assert.Equal(changes, (await ChangeCourtAsync(client, clubId, id, 11)).StatusCode);
        }

        Assert.Equal(10, (await CourtsOfAsync(manager, clubId)).Single(c => c.Id == id).Number);
        // Another Club's court, or none, isn't this Club's to change.
        var theirs = (await CourtsOfAsync(elsewhere, elsewhereId))[0];
        Assert.Equal(HttpStatusCode.NotFound, (await ChangeCourtAsync(manager, clubId, theirs.Id, 30)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await ChangeCourtAsync(manager, clubId, Guid.NewGuid(), 30)).StatusCode);
    }

    [Fact]
    public async Task A_Clubs_managers_close_a_court_for_some_days_or_until_further_notice_and_change_or_remove_it()
    {
        var (clubId, manager) = await ClubAsync();
        var six = (await CourtIdsAsync(manager, clubId, 6))[0];
        Assert.Empty((await CourtsOfAsync(manager, clubId)).Single(c => c.Id == six).Closures);

        // Ahead, for a week; and from today, until further notice. They're listed by their first day, and may overlap.
        var works = await ClosedAsync(manager, clubId, 6, Week(2), Week(3));
        var gone = await ClosedAsync(manager, clubId, 6, Today, null);
        Assert.Equal([(Today, null), (Week(2), Week(3))], await ClosuresOfAsync(manager, clubId, 6));

        // Changed: the works start a day later and end sooner. A closure over by today isn't listed, as it changes nothing.
        var closures = $"/clubs/{clubId}/courts/{six}/closures";
        Assert.Equal(HttpStatusCode.NoContent, (await manager.PutAsJsonAsync($"{closures}/{works}", new { firstDay = Week(2).AddDays(1), lastDay = Week(2).AddDays(3) })).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await manager.PutAsJsonAsync($"{closures}/{gone}", new { firstDay = Today.AddDays(-7), lastDay = Today.AddDays(-1) })).StatusCode);
        Assert.Equal([(Week(2).AddDays(1), Week(2).AddDays(3))], await ClosuresOfAsync(manager, clubId, 6));
        Assert.Equal(HttpStatusCode.NoContent, (await manager.PutAsJsonAsync($"{closures}/{gone}", new { firstDay = Today.AddDays(-7), lastDay = Today })).StatusCode);
        Assert.Equal([(Today.AddDays(-7), Today), (Week(2).AddDays(1), Week(2).AddDays(3))], await ClosuresOfAsync(manager, clubId, 6));

        // Removed.
        Assert.Equal(HttpStatusCode.NoContent, (await manager.DeleteAsync($"{closures}/{works}")).StatusCode);
        Assert.Equal([(Today.AddDays(-7), Today)], await ClosuresOfAsync(manager, clubId, 6));

        // Its last day is on or after its first, and it has a first.
        Assert.Equal(["lastDay"], await ErrorKeysAsync(await CloseCourtAsync(manager, clubId, six, Today, Today.AddDays(-1))));
        Assert.Equal(["lastDay"], await ErrorKeysAsync(await manager.PutAsJsonAsync($"{closures}/{gone}", new { firstDay = Today, lastDay = Today.AddDays(-1) })));
        Assert.Equal(["firstDay"], await ErrorKeysAsync(await manager.PostAsJsonAsync(closures, new { lastDay = Today })));

        // Another Club's court or closure, a closure of another court, or none, isn't this Club's to change.
        var (elsewhereId, elsewhere) = await ClubAsync();
        var theirs = (await CourtIdsAsync(elsewhere, elsewhereId, 1))[0];
        var theirClosure = await ClosedAsync(elsewhere, elsewhereId, 1, Today, null);
        var five = (await CourtIdsAsync(manager, clubId, 5))[0];
        Assert.Equal(HttpStatusCode.NotFound, (await CloseCourtAsync(manager, clubId, theirs, Today, null)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await CloseCourtAsync(manager, clubId, Guid.NewGuid(), Today, null)).StatusCode);
        var theirCourt = $"/clubs/{clubId}/courts/{theirs}/closures/{theirClosure}";
        foreach (var path in new[] { theirCourt, $"/clubs/{clubId}/courts/{five}/closures/{gone}", $"{closures}/{Guid.NewGuid()}" })
        {
            Assert.Equal(HttpStatusCode.NotFound, (await manager.PutAsJsonAsync(path, new { firstDay = Today, lastDay = (DateOnly?)null })).StatusCode);
        }

        // Removing one that isn't on the court changes nothing; another Club's court isn't there to this Club.
        Assert.Equal(HttpStatusCode.NotFound, (await manager.DeleteAsync(theirCourt)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await manager.DeleteAsync($"/clubs/{clubId}/courts/{five}/closures/{gone}")).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await manager.DeleteAsync($"{closures}/{works}")).StatusCode);
        Assert.Equal([(Today.AddDays(-7), Today)], await ClosuresOfAsync(manager, clubId, 6));

        Assert.Equal([(Today, (DateOnly?)null)], await ClosuresOfAsync(elsewhere, elsewhereId, 1));

        // Only its managers change them. A Social manager, who picks courts, sees them; a member doesn't.
        var member = await MemberAsync(manager, clubId, "Mo Member");
        var sam = await SocialManagerAsync(manager, clubId, "Sam Social");
        foreach (var client in new[] { member.Client, sam.Client })
        {
            Assert.Equal(HttpStatusCode.Forbidden, (await CloseCourtAsync(client, clubId, six, Today, null)).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await client.PutAsJsonAsync($"{closures}/{gone}", new { firstDay = Today, lastDay = (DateOnly?)null })).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await client.DeleteAsync($"{closures}/{gone}")).StatusCode);
        }

        Assert.Equal([(Today.AddDays(-7), Today)], await ClosuresOfAsync(sam.Client, clubId, 6));
        Assert.All(await CourtsOfAsync(member.Client, clubId), court => Assert.Empty(court.Closures));
    }

    [Fact]
    public async Task A_Social_picks_its_usual_courts_in_its_own_order_and_a_week_changes_them_for_itself()
    {
        var (clubId, manager) = await ClubAsync();
        var usual = await CourtIdsAsync(manager, clubId, 6, 2, 5);
        var created = await CreatedAsync(manager, clubId, With(Settings(), ("courtIds", usual)));

        var social = await SocialAsync(manager, created.Id);
        Assert.Equal([6, 2, 5], Numbers(social.Courts));
        Assert.Equal((CourtSurface.Acrylic, true), (social.Courts[0].Surface, social.Courts[0].Lights));
        Assert.Equal([6, 2, 5], Numbers(social.NextSession!.Courts));
        var week = await SessionAsync(manager, created.Id, Week(1));
        Assert.Equal([6, 2, 5], Numbers(week.Courts));
        Assert.False(week.Changed);

        // A week of its own courts; the same courts in another order are its own too.
        (await EditWeekAsync(manager, created.Id, Week(1), With(WeekSettings(), ("courtIds", await CourtIdsAsync(manager, clubId, 5, 6))))).EnsureSuccessStatusCode();
        week = await SessionAsync(manager, created.Id, Week(1));
        Assert.Equal([5, 6], Numbers(week.Courts));
        Assert.True(week.Changed);
        week = await SessionAsync(manager, created.Id, Week(2));
        Assert.Equal([6, 2, 5], Numbers(week.Courts));
        (await EditWeekAsync(manager, created.Id, Week(2), With(WeekSettings(), ("courtIds", await CourtIdsAsync(manager, clubId, 2, 6, 5))))).EnsureSuccessStatusCode();
        Assert.True((await SessionAsync(manager, created.Id, Week(2))).Changed);

        // Set back to the Social's, it follows the Social again.
        (await EditWeekAsync(manager, created.Id, Week(1), With(WeekSettings(), ("courtIds", usual)))).EnsureSuccessStatusCode();
        Assert.False((await SessionAsync(manager, created.Id, Week(1))).Changed);

        // The Social's change reaches the weeks that follow it, and not one with its own; the week under way keeps its.
        factory.Clock.Now = London(Today, 19, 30);
        (await UpdateAsync(manager, created.Id, With(Settings(), ("courtIds", await CourtIdsAsync(manager, clubId, 1, 2))))).EnsureSuccessStatusCode();
        social = await SocialAsync(manager, created.Id);
        Assert.Equal([1, 2], Numbers(social.Courts));
        week = await SessionAsync(manager, created.Id, Today);
        Assert.Equal([6, 2, 5], Numbers(week.Courts));
        week = await SessionAsync(manager, created.Id, Week(1));
        Assert.Equal([1, 2], Numbers(week.Courts));
        week = await SessionAsync(manager, created.Id, Week(2));
        Assert.Equal([2, 6, 5], Numbers(week.Courts));
        Assert.Equal([1, 2], (await SessionsAsync(manager, created.Id)).Sessions.Single(s => s.Date == Week(3)).Courts.Select(c => c.Number));
    }

    [Fact]
    public async Task A_Social_or_a_week_picks_one_of_its_Clubs_courts_at_least_each_once_closed_or_not()
    {
        var (clubId, manager) = await ClubAsync();
        var (elsewhereId, elsewhere) = await ClubAsync();
        var created = await CreatedAsync(manager, clubId);
        var one = await CourtIdsAsync(manager, clubId, 1);
        var twice = await CourtIdsAsync(manager, clubId, 1, 1);
        var another = await CourtIdsAsync(elsewhere, elsewhereId, 1);

        foreach (var ids in new[] { [], twice, another, [Guid.NewGuid()] })
        {
            Assert.Equal(["courtIds"], await ErrorKeysAsync(await CreateAsync(manager, clubId, With(Settings(), ("courtIds", ids)))));
            Assert.Equal(["courtIds"], await ErrorKeysAsync(await UpdateAsync(manager, created.Id, With(Settings(), ("courtIds", ids)))));
            Assert.Equal(["courtIds"], await ErrorKeysAsync(await EditWeekAsync(manager, created.Id, Week(1), With(WeekSettings(), ("courtIds", ids)))));
        }

        Assert.Equal(
            ["courtIds"],
            await ErrorKeysAsync(await CreateAsync(manager, clubId, With(Settings(), ("courtIds", Enumerable.Range(0, 31).Select(_ => one[0]).ToList())))));
        var missing = new Dictionary<string, object?>(Settings());
        missing.Remove("courts");
        Assert.Equal(["courtIds"], await ErrorKeysAsync(await manager.PostAsJsonAsync($"/clubs/{clubId}/socials", missing)));

        // A closed court is picked like any other: by a new Social, a Social, and a week.
        await ClosedAsync(manager, clubId, 4, Today, null);
        var withFour = await CourtIdsAsync(manager, clubId, 1, 4);
        Assert.Equal(HttpStatusCode.Created, (await CreateAsync(manager, clubId, With(Settings(), ("courtIds", withFour)))).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await UpdateAsync(manager, created.Id, With(Settings(), ("courtIds", withFour)))).StatusCode);
        Assert.Equal(
            HttpStatusCode.NoContent,
            (await EditWeekAsync(manager, created.Id, Week(1), With(WeekSettings(), ("courtIds", await CourtIdsAsync(manager, clubId, 4, 2))))).StatusCode);
        var week = await SessionAsync(manager, created.Id, Week(1));
        Assert.Equal([4, 2], Numbers(week.Courts));
    }

    [Fact]
    public async Task The_draw_puts_court_1s_games_on_the_first_court_picked_and_each_game_and_round_shows_its_court()
    {
        // Ten on three courts: two of doubles, and B and E take turns on the singles court, court 3.
        var (clubId, manager, socialId, people) = await DrawingAsync("ABCDEFGHIJ", "BE", ("singles", "Allowed"));
        (await EditWeekAsync(manager, socialId, Today, With(WeekSettings(), ("singles", "Allowed"), ("courtIds", await CourtIdsAsync(manager, clubId, 7, 3, 5))))).EnsureSuccessStatusCode();
        await MadeDrawAsync(manager, socialId, Today);

        var draw = await DrawAsync(people['A'].Client, socialId, Today);
        Assert.All(draw.Rounds, round => Assert.Equal([(1, 7), (2, 3), (3, 5)], round.Games.Select(g => (g.Court, g.CourtNumber!.Value))));
        var b = (await YourAsync(people['B'], socialId, Today)).Rounds;
        Assert.All(b.Where(r => r.Singles), round => Assert.Equal((3, (int?)5), (round.Court, round.CourtNumber)));

        // The same courts in another order: the draw follows, and needn't be made again.
        (await EditWeekAsync(manager, socialId, Today, With(WeekSettings(), ("singles", "Allowed"), ("courtIds", await CourtIdsAsync(manager, clubId, 3, 7, 5))))).EnsureSuccessStatusCode();
        draw = await DrawAsync(people['A'].Client, socialId, Today);
        Assert.False(draw.OutOfDate);
        Assert.Equal([3, 7, 5], draw.Rounds[0].Games.Select(g => g.CourtNumber!.Value));
    }

    [Fact]
    public async Task A_picked_id_that_isnt_one_of_the_Clubs_courts_is_left_out_of_the_week_and_its_draw()
    {
        // Eight on courts 1 and 2, and an id first among the Social's picks that is none of the Club's courts, as no
        // request could pick: a court the week doesn't count, nor draw on.
        var (_, manager, socialId, _) = await DrawingAsync("ABCDEFGH", "", ("courts", 2));
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<TennisDbContext>();
            await db.Database.ExecuteSqlAsync(
                $"""UPDATE "Socials" SET "CourtIds" = array_prepend({Guid.NewGuid()}, "CourtIds") WHERE "Id" = {socialId}""");
        }

        await MadeDrawAsync(manager, socialId, Today);
        var week = await SessionAsync(manager, socialId, Today);
        Assert.Equal([1, 2], Numbers(week.Courts));
        Assert.Equal((8, 2), (week.List.Playing.Count, week.List.DoublesCourts));
        Assert.Equal([1, 2], week.Draw!.Rounds[0].Games.Select(g => g.CourtNumber!.Value));
        Assert.False(week.Draw.OutOfDate);
        var social = await SocialAsync(manager, socialId);
        Assert.Equal([1, 2], Numbers(social.Courts));
    }

    [Fact]
    public async Task A_closure_changes_no_week_or_draw_and_tells_the_weeks_managers_on_the_days_it_covers()
    {
        // Twelve on courts 1, 2 and 3, drawn.
        var (clubId, manager, socialId, people) = await DrawingAsync("ABCDEFGHIJKL");
        await MadeDrawAsync(manager, socialId, Today);

        // Court 2 closes from tonight to next week's. Tonight still plays on it: its places and its draw stay as they were.
        factory.Clock.Now = London(Today, 18, 0);
        var works = await ClosedAsync(manager, clubId, 2, Today, Week(1));
        var tonight = await SessionAsync(manager, socialId, Today);
        Assert.Equal([1, 2, 3], Numbers(tonight.Courts));
        Assert.Equal((12, 0, 3), (tonight.List.Playing.Count, tonight.List.Waiting.Count, tonight.List.DoublesCourts));
        Assert.False(tonight.Draw!.OutOfDate);
        Assert.Equal([1, 2, 3], tonight.Draw.Rounds[0].Games.Select(g => g.CourtNumber!.Value));
        await MadeDrawAsync(manager, socialId, Today);
        Assert.Equal([1, 2, 3], (await DrawAsync(manager, socialId, Today)).Rounds[0].Games.Select(g => g.CourtNumber!.Value));

        // Its managers are told, on each week it covers: tonight's and next week's, on the week, its summary and the
        // Social's next. Not the week after, nor the Social's usual courts, which have no date.
        Assert.Equal(["2: 11 July–18 July"], ClosedIn(tonight.Courts));
        Assert.Equal(["2: 11 July–18 July"], ClosedIn((await SessionAsync(manager, socialId, Week(1))).Courts));
        Assert.Empty(ClosedIn((await SessionAsync(manager, socialId, Week(2))).Courts));
        var weeks = (await SessionsAsync(manager, socialId)).Sessions;
        Assert.Equal(["2: 11 July–18 July"], ClosedIn(weeks.Single(w => w.Date == Week(1)).Courts));
        var social = await SocialAsync(manager, socialId);
        Assert.Equal(["2: 11 July–18 July"], ClosedIn(social.NextSession!.Courts));
        Assert.Empty(ClosedIn(social.Courts));

        // Of two it's in, the one that ends last: until further notice.
        await ClosedAsync(manager, clubId, 2, Week(1), null);
        Assert.Equal(["2: 18 July–"], ClosedIn((await SessionAsync(manager, socialId, Week(1))).Courts));
        Assert.Equal(["2: 18 July–"], ClosedIn((await SessionAsync(manager, socialId, Week(2))).Courts));
        Assert.Equal(["2: 11 July–18 July"], ClosedIn((await SessionAsync(manager, socialId, Today)).Courts));

        // Its members aren't told.
        var member = people['A'].Client;
        var theirs = await SessionAsync(member, socialId, Today);
        Assert.Equal([1, 2, 3], Numbers(theirs.Courts));
        Assert.Empty(ClosedIn(theirs.Courts));
        Assert.Empty(ClosedIn((await SessionsAsync(member, socialId)).Sessions.SelectMany(w => w.Courts)));
        Assert.Empty(ClosedIn((await SocialAsync(member, socialId)).NextSession!.Courts));

        // On the Socials lists too: the Club's tells its managers, and neither it nor their Socials tab tells a member.
        Assert.Equal(["2: 11 July–18 July"], ClosedIn((await ClubSocialAsync(manager, clubId, socialId)).NextSession!.Courts));
        Assert.Empty(ClosedIn((await ClubSocialAsync(member, clubId, socialId)).NextSession!.Courts));
        var tab = (await member.GetFromJsonAsync<GetMemberSocialsResponse>("/socials"))!.Clubs.SelectMany(c => c.Socials).Single(s => s.Social.Id == socialId);
        Assert.Empty(ClosedIn(tab.Social.NextSession!.Courts));
        Assert.Empty(ClosedIn(tab.Week!.Courts));

        // Removed, it tells nobody.
        Assert.Equal(HttpStatusCode.NoContent, (await manager.DeleteAsync($"/clubs/{clubId}/courts/{(await CourtIdsAsync(manager, clubId, 2))[0]}/closures/{works}")).StatusCode);
        Assert.Empty(ClosedIn((await SessionAsync(manager, socialId, Today)).Courts));
    }

    [Fact]
    public async Task A_week_whose_every_court_is_closed_is_drawn_on_them()
    {
        var (clubId, manager, socialId, _) = await DrawingAsync("ABCD", "", ("courts", 1));
        await ClosedAsync(manager, clubId, 1, Today, null);

        var week = await SessionAsync(manager, socialId, Today);
        Assert.Equal((4, 0), (week.List.Playing.Count, week.List.Waiting.Count));
        await MadeDrawAsync(manager, socialId, Today);
        Assert.Equal([1], (await DrawAsync(manager, socialId, Today)).Rounds[0].Games.Select(g => g.CourtNumber!.Value));
    }
}
