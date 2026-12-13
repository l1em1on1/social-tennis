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
/// Club courts: a Club's Managers list its courts, and disable one while it can't be played on; a Social picks
/// its usual courts from them, and a week its own; the draw's courts are the week's, by number; and a disabled court
/// is played without by the weeks still to start, and kept by those under way or played.
/// </summary>
public partial class SocialsTests
{
    private static async Task<HttpResponseMessage> AddCourtAsync(HttpClient client, Guid clubId, int number, string surface = "Astro", bool lights = false) =>
        await client.PostAsJsonAsync($"/clubs/{clubId}/courts", new { number, surface, lights });

    private static async Task<HttpResponseMessage> ChangeCourtAsync(
        HttpClient client, Guid clubId, Guid courtId, int number, string surface = "Astro", bool lights = false, bool disabled = false) =>
        await client.PutAsJsonAsync($"/clubs/{clubId}/courts/{courtId}", new { number, surface, lights, disabled });

    /// <summary>Disables, or enables, one of the Club's courts by number, as it is otherwise.</summary>
    private static async Task SetDisabledAsync(HttpClient manager, Guid clubId, int number, bool disabled)
    {
        var court = (await CourtsOfAsync(manager, clubId)).Single(c => c.Number == number);
        var response = await ChangeCourtAsync(manager, clubId, court.Id, court.Number, court.Surface.ToString(), court.Lights, disabled);
        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
    }

    private static int[] Numbers(IEnumerable<SocialCourt> courts) => [.. courts.Select(c => c.Number)];

    /// <summary>The courts a week plays on, by number: those it picks that aren't closed.</summary>
    private static int[] PlayedOn(GetSocialSessionResponse week) => Numbers(week.Courts.Where(c => !c.Closed));

    private static int[] ClosedIn(GetSocialSessionResponse week) => Numbers(week.Courts.Where(c => c.Closed));

    /// <summary>A week's courts as "1 3 | 2": those it plays on, then those closed.</summary>
    private static async Task<string> CourtsOfWeekAsync(HttpClient client, Guid socialId, DateOnly date)
    {
        var week = await SessionAsync(client, socialId, date);
        return $"{string.Join(' ', PlayedOn(week))} | {string.Join(' ', ClosedIn(week))}";
    }

    /// <summary>A week's courts, as <see cref="CourtsOfWeekAsync"/> says them, and whether it's a week of its own.</summary>
    private static async Task<(string Courts, bool Changed)> CourtsAndChangedAsync(HttpClient client, Guid socialId, DateOnly date) =>
        (await CourtsOfWeekAsync(client, socialId, date), (await SessionAsync(client, socialId, date)).Changed);

    /// <summary>
    /// A court's change made while something else holds the Social's lock, as a draw or a change to its weeks does: the
    /// change waits for it, and <paramref name="meanwhile"/> happens before it's let go.
    /// </summary>
    private async Task<HttpResponseMessage> WhileSocialLockedAsync(Guid socialId, Func<Task<HttpResponseMessage>> change, Action meanwhile)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<TennisDbContext>();
        await using var holding = await db.Database.BeginTransactionAsync();
        await AdvisoryLocks.TakeAsync(db, AdvisoryLock.Social, socialId, CancellationToken.None);
        var changing = change();
        await Task.Delay(500);
        Assert.False(changing.IsCompleted, "The court's change didn't wait for the Social's lock.");
        meanwhile();
        await holding.CommitAsync();
        return await changing;
    }

    private async Task<HttpResponseMessage> SetDisabledWhileSocialLockedAsync(
        HttpClient manager, Guid clubId, Guid socialId, int number, bool disabled, Action meanwhile)
    {
        var court = (await CourtsOfAsync(manager, clubId)).Single(c => c.Number == number);
        return await WhileSocialLockedAsync(
            socialId,
            () => ChangeCourtAsync(manager, clubId, court.Id, court.Number, court.Surface.ToString(), court.Lights, disabled),
            meanwhile);
    }

    [Fact]
    public async Task A_Clubs_manager_adds_and_changes_its_courts_and_its_members_see_them()
    {
        var (clubId, manager) = await ClubAsync();
        var courts = await CourtsOfAsync(manager, clubId);
        Assert.Equal(Enumerable.Range(1, ClubCourts), courts.Select(c => c.Number));
        Assert.Equal((CourtSurface.Astro, false, false), (courts[0].Surface, courts[0].Lights, courts[0].Disabled));
        Assert.Equal((CourtSurface.Acrylic, true, false), (courts[1].Surface, courts[1].Lights, courts[1].Disabled));

        var added = await AddCourtAsync(manager, clubId, 12, "Acrylic", lights: true);
        Assert.Equal(HttpStatusCode.Created, added.StatusCode);
        var id = (await added.Content.ReadFromJsonAsync<AddClubCourtResponse>())!.Id;
        Assert.Equal((12, CourtSurface.Acrylic, true), (await CourtsOfAsync(manager, clubId)).Where(c => c.Id == id).Select(c => (c.Number, c.Surface, c.Lights)).Single());

        // Two can't share a number, added or changed.
        var taken = await AddCourtAsync(manager, clubId, 12);
        Assert.Equal((HttpStatusCode.Conflict, "court-number-taken"), (taken.StatusCode, await ProblemTypeAsync(taken)));
        taken = await ChangeCourtAsync(manager, clubId, id, 3);
        Assert.Equal((HttpStatusCode.Conflict, "court-number-taken"), (taken.StatusCode, await ProblemTypeAsync(taken)));

        // Changed, then disabled, then enabled again: it keeps its number.
        Assert.Equal(HttpStatusCode.NoContent, (await ChangeCourtAsync(manager, clubId, id, 10, "Astro", lights: false)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await ChangeCourtAsync(manager, clubId, id, 10, disabled: true)).StatusCode);
        Assert.Equal((10, CourtSurface.Astro, false, true), (await CourtsOfAsync(manager, clubId)).Where(c => c.Id == id).Select(c => (c.Number, c.Surface, c.Lights, c.Disabled)).Single());
        await SetDisabledAsync(manager, clubId, 10, disabled: false);
        Assert.False((await CourtsOfAsync(manager, clubId)).Single(c => c.Id == id).Disabled);
        // Courts are listed by number.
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
            Assert.Equal(changes, (await ChangeCourtAsync(client, clubId, id, 10, disabled: true)).StatusCode);
        }

        Assert.False((await CourtsOfAsync(manager, clubId)).Single(c => c.Id == id).Disabled);
        // Another Club's court, or none, isn't this Club's to change.
        var theirs = (await CourtsOfAsync(elsewhere, elsewhereId))[0];
        Assert.Equal(HttpStatusCode.NotFound, (await ChangeCourtAsync(manager, clubId, theirs.Id, 30)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await ChangeCourtAsync(manager, clubId, Guid.NewGuid(), 30)).StatusCode);
    }

    [Fact]
    public async Task A_Social_picks_its_usual_courts_in_its_own_order_and_a_week_changes_them_for_itself()
    {
        var (clubId, manager) = await ClubAsync();
        var usual = await CourtIdsAsync(manager, clubId, 6, 2, 5);
        var created = await CreatedAsync(manager, clubId, With(Settings(), ("courtIds", usual)));

        var social = await SocialAsync(manager, created.Id);
        Assert.Equal([6, 2, 5], Numbers(social.Courts));
        Assert.Equal((CourtSurface.Acrylic, true, false), (social.Courts[0].Surface, social.Courts[0].Lights, social.Courts[0].Closed));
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
        Assert.Equal([6, 2, 5], PlayedOn(week));
        week = await SessionAsync(manager, created.Id, Week(1));
        Assert.Equal([1, 2], PlayedOn(week));
        week = await SessionAsync(manager, created.Id, Week(2));
        Assert.Equal([2, 6, 5], PlayedOn(week));
        Assert.Equal([1, 2], (await SessionsAsync(manager, created.Id)).Sessions.Single(s => s.Date == Week(3)).Courts.Select(c => c.Number));
    }

    [Fact]
    public async Task A_Social_or_a_week_picks_one_of_its_Clubs_enabled_courts_at_least_each_once()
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

        // A disabled court can't be picked anew. One picked already stays, so it comes back when it's enabled: by the
        // Social, and by a week of its own, or one set back to the Social's.
        await SetDisabledAsync(manager, clubId, 3, disabled: true);
        await SetDisabledAsync(manager, clubId, 4, disabled: true);
        var withFour = await CourtIdsAsync(manager, clubId, 1, 4);
        Assert.Equal(["courtIds"], await ErrorKeysAsync(await CreateAsync(manager, clubId, With(Settings(), ("courtIds", withFour)))));
        Assert.Equal(["courtIds"], await ErrorKeysAsync(await UpdateAsync(manager, created.Id, With(Settings(), ("courtIds", withFour)))));
        Assert.Equal(["courtIds"], await ErrorKeysAsync(await EditWeekAsync(manager, created.Id, Week(1), With(WeekSettings(), ("courtIds", withFour)))));
        Assert.Equal(HttpStatusCode.NoContent, (await UpdateAsync(manager, created.Id, Settings())).StatusCode);
        Assert.Equal(
            HttpStatusCode.NoContent,
            (await EditWeekAsync(manager, created.Id, Week(1), With(WeekSettings(), ("courtIds", await CourtIdsAsync(manager, clubId, 3, 1))))).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await EditWeekAsync(manager, created.Id, Week(1), WeekSettings())).StatusCode);
        Assert.Equal("1 2 | 3", await CourtsOfWeekAsync(manager, created.Id, Week(1)));
        Assert.False((await SessionAsync(manager, created.Id, Week(1))).Changed);
        Assert.True((await SocialAsync(manager, created.Id)).Courts[2].Closed);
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
    public async Task A_disabled_court_is_played_without_by_the_weeks_still_to_start_and_kept_by_those_under_way_or_played()
    {
        // Twelve on courts 1, 2 and 3, drawn.
        var (clubId, manager, socialId, _) = await DrawingAsync("ABCDEFGHIJKL");
        await MadeDrawAsync(manager, socialId, Today);

        // Court 2 closes before tonight: tonight and the weeks to come play on 1 and 3, and tell their managers. Tonight's
        // places follow, and its draw is out of date, its third court without one now.
        factory.Clock.Now = London(Today, 18, 0);
        await SetDisabledAsync(manager, clubId, 2, disabled: true);
        Assert.Equal("1 3 | 2", await CourtsOfWeekAsync(manager, socialId, Today));
        var tonight = await SessionAsync(manager, socialId, Today);
        Assert.False(tonight.Changed);
        Assert.Equal((8, 4, 2), (tonight.List.Playing.Count, tonight.List.Waiting.Count, tonight.List.DoublesCourts));
        Assert.Equal((true, 3), (tonight.Draw!.OutOfDate, tonight.Draw.DoublesCourts));
        Assert.Equal(["I", "J", "K", "L"], tonight.Draw.NowOut.Select(e => e.Name));
        Assert.Equal([1, 3, null], tonight.Draw.Rounds[0].Games.Select(g => g.CourtNumber));
        Assert.Equal("1 3 | 2", await CourtsOfWeekAsync(manager, socialId, Week(1)));
        // The Social keeps it among its usual courts.
        var social = await SocialAsync(manager, socialId);
        Assert.Equal([1, 2, 3], Numbers(social.Courts));
        Assert.True(social.Courts[1].Closed);
        await MadeDrawAsync(manager, socialId, Today);
        Assert.Equal([1, 3], (await DrawAsync(manager, socialId, Today)).Rounds[0].Games.Select(g => g.CourtNumber!.Value));

        // Enabled again once tonight is under way: tonight was played without it, and the weeks to come have it back.
        factory.Clock.Now = London(Today, 19, 30);
        await SetDisabledAsync(manager, clubId, 2, disabled: false);
        Assert.Equal("1 3 | ", await CourtsOfWeekAsync(manager, socialId, Today));
        Assert.False((await DrawAsync(manager, socialId, Today)).OutOfDate);
        Assert.Equal("1 2 3 | ", await CourtsOfWeekAsync(manager, socialId, Week(1)));

        // Court 3 closes while tonight is under way: tonight keeps it, and next week plays without it.
        factory.Clock.Now = London(Today, 19, 40);
        await SetDisabledAsync(manager, clubId, 3, disabled: true);
        Assert.Equal("1 3 | ", await CourtsOfWeekAsync(manager, socialId, Today));
        Assert.Equal("1 2 | 3", await CourtsOfWeekAsync(manager, socialId, Week(1)));

        // Next week is played without it, then it's enabled: that week stays as it was played, and the one after has it.
        factory.Clock.Now = London(Week(1), 21, 30);
        await SetDisabledAsync(manager, clubId, 3, disabled: false);
        Assert.Equal("1 3 | ", await CourtsOfWeekAsync(manager, socialId, Today));
        Assert.Equal("1 2 | ", await CourtsOfWeekAsync(manager, socialId, Week(1)));
        Assert.Equal("1 2 3 | ", await CourtsOfWeekAsync(manager, socialId, Week(2)));
    }

    [Fact]
    public async Task Enabling_a_court_again_changes_nothing_else_about_a_week_played_without_it()
    {
        // Courts 2 and 3 close before tonight, which is played on court 1 alone.
        var (clubId, manager, socialId, _) = await DrawingAsync("ABCD");
        factory.Clock.Now = London(Today, 18, 0);
        await SetDisabledAsync(manager, clubId, 2, disabled: true);
        await SetDisabledAsync(manager, clubId, 3, disabled: true);
        factory.Clock.Now = London(Today, 21, 30);
        Assert.Equal("1 | 2 3", await CourtsOfWeekAsync(manager, socialId, Today));

        // Court 2 opens again: tonight was played without it, and court 3 is still closed for it. Nobody changed tonight.
        await SetDisabledAsync(manager, clubId, 2, disabled: false);
        Assert.Equal(("1 | 3", false), await CourtsAndChangedAsync(manager, socialId, Today));
        await SetDisabledAsync(manager, clubId, 3, disabled: false);
        Assert.Equal(("1 | ", false), await CourtsAndChangedAsync(manager, socialId, Today));
        Assert.Equal("1 2 3 | ", await CourtsOfWeekAsync(manager, socialId, Week(1)));

        // A change to the Social since leaves it as it was played.
        (await UpdateAsync(manager, socialId, With(Settings(), ("courts", 2)))).EnsureSuccessStatusCode();
        Assert.Equal("1 | ", await CourtsOfWeekAsync(manager, socialId, Today));
        Assert.Equal("1 2 | ", await CourtsOfWeekAsync(manager, socialId, Week(1)));
    }

    /// <summary>
    /// The cap is what enabling a court for one Social sends today, its sign-in check included. A change that needs
    /// another command on purpose raises it.
    /// </summary>
    [Fact]
    public async Task Enabling_a_court_reads_the_Socials_that_pick_it_all_at_once()
    {
        // Two Clubs, one with a Social on courts 1, 2 and 3 and one with three; court 2 closes before tonight in both.
        var clubs = new List<(Guid ClubId, HttpClient Manager, List<Guid> SocialIds)>();
        foreach (var socials in new[] { 1, 3 })
        {
            var (clubId, manager) = await ClubAsync();
            var socialIds = new List<Guid>();
            for (var i = 1; i <= socials; i++)
            {
                socialIds.Add((await CreatedAsync(manager, clubId, Settings($"Social {i}"))).Id);
            }

            clubs.Add((clubId, manager, socialIds));
        }

        factory.Clock.Now = London(Today, 18, 0);
        foreach (var (clubId, manager, _) in clubs)
        {
            await SetDisabledAsync(manager, clubId, 2, disabled: true);
        }

        // Enabled again once tonight is under way, through a host that counts the commands each Club's change sends.
        factory.Clock.Now = London(Today, 19, 30);
        var counter = new CommandCounter();
        using var host = counter.Counting(factory);
        using var client = host.CreateClient();
        var sent = new List<int>();
        foreach (var (clubId, manager, _) in clubs)
        {
            var court = (await CourtsOfAsync(manager, clubId)).Single(c => c.Number == 2);
            client.DefaultRequestHeaders.Authorization = manager.DefaultRequestHeaders.Authorization;
            var before = counter.Commands;
            var enabled = await ChangeCourtAsync(client, clubId, court.Id, court.Number, court.Surface.ToString(), court.Lights, disabled: false);
            Assert.Equal(HttpStatusCode.NoContent, enabled.StatusCode);
            sent.Add(counter.Commands - before);
        }

        // Every Social's tonight was played without it, and its weeks to come have it back.
        foreach (var (_, manager, socialIds) in clubs)
        {
            foreach (var socialId in socialIds)
            {
                Assert.Equal("1 3 | ", await CourtsOfWeekAsync(manager, socialId, Today));
                Assert.Equal("1 2 3 | ", await CourtsOfWeekAsync(manager, socialId, Week(1)));
            }
        }

        // Each Social's lock is a command of its own; the Socials, their weeks and the courts are read once for them all.
        Assert.InRange(sent[0], 1, 11);
        Assert.Equal(sent[0] + 2, sent[1]);
    }

    [Fact]
    public async Task A_week_that_starts_while_its_court_waits_to_be_enabled_is_played_without_it()
    {
        var (clubId, manager, socialId, _) = await DrawingAsync("ABCD");
        factory.Clock.Now = London(Today, 18, 0);
        await SetDisabledAsync(manager, clubId, 2, disabled: true);

        // Enabled at 18:59, while a change to the Social holds its lock until tonight has started.
        factory.Clock.Now = London(Today, 18, 59);
        var enabled = await SetDisabledWhileSocialLockedAsync(manager, clubId, socialId, 2, disabled: false, () => factory.Clock.Now = London(Today, 19, 0));

        Assert.Equal(HttpStatusCode.NoContent, enabled.StatusCode);
        Assert.Equal("1 3 | ", await CourtsOfWeekAsync(manager, socialId, Today));
        Assert.Equal("1 2 3 | ", await CourtsOfWeekAsync(manager, socialId, Week(1)));
    }

    [Fact]
    public async Task Disabling_a_court_waits_for_a_change_to_a_Social_that_picks_it()
    {
        // Twelve on courts 1, 2 and 3: a draw made while court 3 closes is made on the courts as they are once it has.
        var (clubId, manager, socialId, _) = await DrawingAsync("ABCDEFGHIJKL");
        var disabled = await SetDisabledWhileSocialLockedAsync(manager, clubId, socialId, 3, disabled: true, () => { });
        Assert.Equal(HttpStatusCode.NoContent, disabled.StatusCode);

        await MadeDrawAsync(manager, socialId, Today);
        var tonight = await SessionAsync(manager, socialId, Today);
        Assert.Equal("1 2 | 3", await CourtsOfWeekAsync(manager, socialId, Today));
        Assert.Equal((false, 2), (tonight.Draw!.OutOfDate, tonight.Draw.DoublesCourts));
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
        Assert.Equal("1 2 | ", await CourtsOfWeekAsync(manager, socialId, Today));
        Assert.Equal((8, 2), (week.List.Playing.Count, week.List.DoublesCourts));
        Assert.Equal([1, 2], week.Draw!.Rounds[0].Games.Select(g => g.CourtNumber!.Value));
        Assert.False(week.Draw.OutOfDate);
        var social = await SocialAsync(manager, socialId);
        Assert.Equal([1, 2], Numbers(social.Courts));
    }

    [Fact]
    public async Task A_week_whose_courts_are_all_closed_has_nobody_to_draw()
    {
        var (clubId, manager, socialId, _) = await DrawingAsync("ABCD", "", ("courts", 1));
        await SetDisabledAsync(manager, clubId, 1, disabled: true);

        Assert.Equal(" | 1", await CourtsOfWeekAsync(manager, socialId, Today));
        var week = await SessionAsync(manager, socialId, Today);
        Assert.Equal((0, 4), (week.List.Playing.Count, week.List.Waiting.Count));
        var refused = await MakeDrawAsync(manager, socialId, Today);
        Assert.Equal((HttpStatusCode.Conflict, "no-courts"), (refused.StatusCode, await ProblemTypeAsync(refused)));
    }
}
