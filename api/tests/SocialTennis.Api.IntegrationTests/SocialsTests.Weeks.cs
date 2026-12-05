using System.Globalization;
using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// A Social's weeks (#15, ADR-0038): each opens for replies when the one before it ends, where the Club is; a manager
/// opens one early, cancels one, which then counts as ended, and changes one for itself; a change to the Social reaches
/// the weeks still to start; and ending it keeps the weeks played.
/// </summary>
public partial class SocialsTests
{
    /// <summary>A time on a date in London in July, on summer time, as the clock gives it: in UTC.</summary>
    private static DateTimeOffset London(DateOnly date, int hour, int minute = 0) =>
        new DateTimeOffset(date.ToDateTime(new TimeOnly(hour, minute)), TimeSpan.FromHours(1)).ToUniversalTime();

    private static DateOnly Week(int n) => Today.AddDays(7 * n);

    private static async Task<GetSocialSessionResponse> SessionAsync(HttpClient client, Guid socialId, DateOnly date) =>
        (await client.GetFromJsonAsync<GetSocialSessionResponse>($"/socials/{socialId}/sessions/{Iso(date)}"))!;

    private static async Task<SocialSessionStatus> StatusAsync(HttpClient client, Guid socialId, DateOnly date) =>
        (await SessionAsync(client, socialId, date)).Status;

    private static async Task<GetSocialSessionsResponse> SessionsAsync(HttpClient client, Guid socialId, string query = "") =>
        (await client.GetFromJsonAsync<GetSocialSessionsResponse>($"/socials/{socialId}/sessions{query}"))!;

    private static async Task<HttpResponseMessage> EditWeekAsync(HttpClient client, Guid socialId, DateOnly date, Dictionary<string, object?> settings) =>
        await client.PutAsJsonAsync(
            $"/socials/{socialId}/sessions/{Iso(date)}", await WithCourtIdsAsync(client, await ClubOfAsync(client, socialId), settings));

    private static Task<HttpResponseMessage> CancelAsync(HttpClient client, Guid socialId, DateOnly date) =>
        client.PutAsync($"/socials/{socialId}/sessions/{Iso(date)}/cancelled", null);

    private static Task<HttpResponseMessage> UncancelAsync(HttpClient client, Guid socialId, DateOnly date) =>
        client.DeleteAsync($"/socials/{socialId}/sessions/{Iso(date)}/cancelled");

    private static Task<HttpResponseMessage> OpenAsync(HttpClient client, Guid socialId, DateOnly date) =>
        client.PutAsync($"/socials/{socialId}/sessions/{Iso(date)}/open", null);

    [Fact]
    public async Task The_next_week_opens_when_the_one_before_ends_where_the_Club_is()
    {
        var (clubId, manager) = await ClubAsync();
        var created = await CreatedAsync(manager, clubId);
        var upcoming = await SessionsAsync(manager, created.Id);
        Assert.Equal(
            [(Week(0), SocialSessionStatus.Open), (Week(1), SocialSessionStatus.Upcoming)],
            upcoming.Sessions.Take(2).Select(s => (s.Date, s.Status)));

        // 20:59 in London is 19:59 UTC: the first week is being played, and the next waits for it.
        factory.Clock.Now = London(Week(0), 20, 59);
        Assert.Equal(SocialSessionStatus.Started, await StatusAsync(manager, created.Id, Week(0)));
        Assert.Equal(SocialSessionStatus.Upcoming, await StatusAsync(manager, created.Id, Week(1)));

        // 21:00 in London, an hour before 21:00 UTC: it has ended, and next week is open.
        factory.Clock.Now = London(Week(0), 21, 0);
        Assert.Equal(SocialSessionStatus.Ended, await StatusAsync(manager, created.Id, Week(0)));
        Assert.Equal(SocialSessionStatus.Open, await StatusAsync(manager, created.Id, Week(1)));
        Assert.Equal(Week(1), (await SocialAsync(manager, created.Id)).NextSession!.Date);
        Assert.Equal([Week(0)], (await SessionsAsync(manager, created.Id, "?past=true")).Sessions.Select(s => s.Date));
        Assert.Equal(Week(1), (await SessionsAsync(manager, created.Id)).Sessions[0].Date);
    }

    [Fact]
    public async Task A_Club_in_another_time_zone_opens_its_weeks_by_its_own_clock()
    {
        var (clubId, manager) = await ClubAsync();
        await using (var scope = factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<TennisDbContext>();
            await db.Clubs.Where(c => c.Id == clubId).ExecuteUpdateAsync(set => set.SetProperty(c => c.TimeZone, "America/New_York"));
        }

        // The clock's 23:30 UTC on 10 July is 19:30 that day in New York, so a social at 20:00 starts that evening.
        var newYorkToday = Today.AddDays(-1);
        var created = await CreatedAsync(manager, clubId, With(Settings(weekday: Weekdays.Of(newYorkToday)), ("startTime", "20:00"), ("endTime", "22:00")));
        Assert.Equal(newYorkToday, created.FirstDate);

        // 22:00 in New York is 02:00 UTC the next day.
        factory.Clock.Now = new DateTimeOffset(Today.ToDateTime(new TimeOnly(1, 59)), TimeSpan.Zero);
        Assert.Equal(SocialSessionStatus.Started, await StatusAsync(manager, created.Id, newYorkToday));
        factory.Clock.Now = new DateTimeOffset(Today.ToDateTime(new TimeOnly(2, 0)), TimeSpan.Zero);
        Assert.Equal(SocialSessionStatus.Ended, await StatusAsync(manager, created.Id, newYorkToday));
        Assert.Equal(SocialSessionStatus.Open, await StatusAsync(manager, created.Id, newYorkToday.AddDays(7)));
    }

    [Fact]
    public async Task A_manager_opens_a_week_early()
    {
        var (clubId, manager) = await ClubAsync();
        var created = await CreatedAsync(manager, clubId);

        Assert.Equal(HttpStatusCode.NoContent, (await OpenAsync(manager, created.Id, Week(2))).StatusCode);
        Assert.Equal(SocialSessionStatus.Open, await StatusAsync(manager, created.Id, Week(2)));
        Assert.Equal(SocialSessionStatus.Upcoming, await StatusAsync(manager, created.Id, Week(1)));
        // Open already: nothing changes.
        Assert.Equal(HttpStatusCode.NoContent, (await OpenAsync(manager, created.Id, Week(2))).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await OpenAsync(manager, created.Id, Week(0))).StatusCode);

        (await CancelAsync(manager, created.Id, Week(3))).EnsureSuccessStatusCode();
        var cancelled = await OpenAsync(manager, created.Id, Week(3));
        Assert.Equal(HttpStatusCode.Conflict, cancelled.StatusCode);
        Assert.Equal("session-cancelled", await ProblemTypeAsync(cancelled));
    }

    [Fact]
    public async Task A_cancelled_week_counts_as_ended_so_the_next_one_opens()
    {
        var (clubId, manager) = await ClubAsync();
        var created = await CreatedAsync(manager, clubId);

        Assert.Equal(HttpStatusCode.NoContent, (await CancelAsync(manager, created.Id, Week(0))).StatusCode);
        Assert.Equal(SocialSessionStatus.Cancelled, await StatusAsync(manager, created.Id, Week(0)));
        Assert.Equal(SocialSessionStatus.Open, await StatusAsync(manager, created.Id, Week(1)));
        Assert.Equal(Week(1), (await SocialAsync(manager, created.Id)).NextSession!.Date);
        // Again: nothing changes.
        Assert.Equal(HttpStatusCode.NoContent, (await CancelAsync(manager, created.Id, Week(0))).StatusCode);

        // Back on: it's open again, and the week after it, open already, stays open.
        Assert.Equal(HttpStatusCode.NoContent, (await UncancelAsync(manager, created.Id, Week(0))).StatusCode);
        Assert.Equal(SocialSessionStatus.Open, await StatusAsync(manager, created.Id, Week(0)));
        Assert.Equal(SocialSessionStatus.Open, await StatusAsync(manager, created.Id, Week(1)));
        Assert.Equal(HttpStatusCode.NoContent, (await UncancelAsync(manager, created.Id, Week(0))).StatusCode);
    }

    [Fact]
    public async Task A_week_the_clock_opened_stays_open_when_a_cancelled_week_before_it_comes_back()
    {
        var (clubId, manager) = await ClubAsync();
        var created = await CreatedAsync(manager, clubId);
        (await CancelAsync(manager, created.Id, Week(1))).EnsureSuccessStatusCode();

        // The first week ends; the second is cancelled, so the third opens.
        factory.Clock.Now = London(Week(0), 21, 0);
        Assert.Equal(SocialSessionStatus.Open, await StatusAsync(manager, created.Id, Week(2)));

        (await UncancelAsync(manager, created.Id, Week(1))).EnsureSuccessStatusCode();
        Assert.Equal(SocialSessionStatus.Open, await StatusAsync(manager, created.Id, Week(1)));
        Assert.Equal(SocialSessionStatus.Open, await StatusAsync(manager, created.Id, Week(2)));
    }

    [Fact]
    public async Task A_week_changes_its_own_settings_and_note()
    {
        var (clubId, manager) = await ClubAsync();
        var created = await CreatedAsync(manager, clubId);

        var own = With(
            WeekSettings(),
            ("startTime", "18:30"),
            ("endTime", "20:30"),
            ("courts", 5),
            ("format", "UpAndDownTheRiver"),
            ("riverStart", "AtRandom"),
            ("singles", "Allowed"),
            ("note", "Courts 5 to 9 tonight.\nBring a torch."));
        Assert.Equal(HttpStatusCode.NoContent, (await EditWeekAsync(manager, created.Id, Week(1), own)).StatusCode);

        var week = await SessionAsync(manager, created.Id, Week(1));
        Assert.Equal(
            (new TimeOnly(18, 30), new TimeOnly(20, 30), 5, SocialFormat.UpAndDownTheRiver, (RiverStart?)RiverStart.AtRandom, SocialSingles.Allowed),
            (week.StartTime, week.EndTime, week.Courts.Count, week.Format, week.RiverStart, week.Singles));
        Assert.Equal("Courts 5 to 9 tonight.\nBring a torch.", week.Note);
        Assert.True(week.Changed);
        Assert.True(week.CanManage);
        var next = await SessionAsync(manager, created.Id, Week(2));
        Assert.Equal((new TimeOnly(19, 0), 3, false, (string?)null), (next.StartTime, next.Courts.Count, next.Changed, next.Note));

        // Set back to the Social's: it follows the Social again.
        (await EditWeekAsync(manager, created.Id, Week(1), WeekSettings())).EnsureSuccessStatusCode();
        week = await SessionAsync(manager, created.Id, Week(1));
        Assert.Equal((false, (string?)null), (week.Changed, week.Note));

        Assert.Equal(["endTime"], await ErrorKeysAsync(await EditWeekAsync(manager, created.Id, Week(1), With(WeekSettings(), ("endTime", "18:00")))));
        Assert.Equal(["riverStart"], await ErrorKeysAsync(await EditWeekAsync(manager, created.Id, Week(1), With(WeekSettings(), ("format", "UpAndDownTheRiver")))));
        Assert.Equal(["courtIds"], await ErrorKeysAsync(await EditWeekAsync(manager, created.Id, Week(1), With(WeekSettings(), ("courts", 0)))));
        Assert.Equal(["note"], await ErrorKeysAsync(await EditWeekAsync(manager, created.Id, Week(1), With(WeekSettings(), ("note", new string('x', 501))))));
        // At least one round of the Social's 20 minutes.
        Assert.Equal(["endTime"], await ErrorKeysAsync(await EditWeekAsync(manager, created.Id, Week(1), With(WeekSettings(), ("endTime", "19:15")))));
    }

    [Fact]
    public async Task A_change_to_the_Social_reaches_the_weeks_still_to_start_but_not_what_a_week_changed_for_itself()
    {
        var (clubId, manager) = await ClubAsync();
        var created = await CreatedAsync(manager, clubId);
        (await EditWeekAsync(manager, created.Id, Week(2), With(WeekSettings(), ("courts", 5)))).EnsureSuccessStatusCode();

        // The first week has been played, and the second is open.
        factory.Clock.Now = London(Week(0), 21, 0);
        var changed = With(Settings("Late Social"), ("startTime", "19:30"), ("endTime", "21:30"), ("courts", 4));
        Assert.Equal(HttpStatusCode.NoContent, (await UpdateAsync(manager, created.Id, changed)).StatusCode);

        var social = await SocialAsync(manager, created.Id);
        Assert.Equal(("Late Social", new TimeOnly(19, 30), 4), (social.Name, social.StartTime, social.Courts.Count));
        // Played before the change: as it was.
        var played = await SessionAsync(manager, created.Id, Week(0));
        Assert.Equal((new TimeOnly(19, 0), new TimeOnly(21, 0), 3, true), (played.StartTime, played.EndTime, played.Courts.Count, played.Changed));
        // Open, with nothing of its own: it follows.
        var open = await SessionAsync(manager, created.Id, Week(1));
        Assert.Equal((new TimeOnly(19, 30), 4, false, SocialSessionStatus.Open), (open.StartTime, open.Courts.Count, open.Changed, open.Status));
        // Its own courts stay, and the rest follows.
        var own = await SessionAsync(manager, created.Id, Week(2));
        Assert.Equal((new TimeOnly(19, 30), new TimeOnly(21, 30), 5, true), (own.StartTime, own.EndTime, own.Courts.Count, own.Changed));
        Assert.Equal((new TimeOnly(19, 30), 4), ((await SessionAsync(manager, created.Id, Week(3))).StartTime, (await SessionAsync(manager, created.Id, Week(3))).Courts.Count));
    }

    [Fact]
    public async Task A_longer_round_cant_leave_a_week_to_come_shorter_than_one()
    {
        var (clubId, manager) = await ClubAsync();
        var created = await CreatedAsync(manager, clubId);
        (await EditWeekAsync(manager, created.Id, Week(1), With(WeekSettings(), ("endTime", "19:45")))).EnsureSuccessStatusCode();

        var refused = await UpdateAsync(manager, created.Id, With(Settings(), ("roundMinutes", 60)));
        Assert.Equal(["roundMinutes"], await ErrorKeysAsync(refused));
        Assert.Equal(20, (await SocialAsync(manager, created.Id)).RoundMinutes);

        Assert.Equal(HttpStatusCode.NoContent, (await UpdateAsync(manager, created.Id, With(Settings(), ("roundMinutes", 45)))).StatusCode);
    }

    [Fact]
    public async Task A_week_being_played_keeps_its_round_and_scores_when_the_Social_changes()
    {
        var (clubId, manager) = await ClubAsync();
        var created = await CreatedAsync(manager, clubId, With(Settings(), ("endTime", "20:00"), ("roundMinutes", 30)));
        factory.Clock.Now = London(Week(0), 19, 30);

        (await UpdateAsync(manager, created.Id, With(Settings(), ("endTime", "21:30"), ("roundMinutes", 90), ("keepScores", true)))).EnsureSuccessStatusCode();

        var tonight = await SessionAsync(manager, created.Id, Week(0));
        Assert.Equal((new TimeOnly(20, 0), 30, false, true), (tonight.EndTime, tonight.RoundMinutes, tonight.KeepScores, tonight.Changed));
        var next = await SessionAsync(manager, created.Id, Week(1));
        Assert.Equal((new TimeOnly(21, 30), 90, true, false), (next.EndTime, next.RoundMinutes, next.KeepScores, next.Changed));
    }

    [Fact]
    public async Task A_week_that_has_started_cant_change()
    {
        var (clubId, manager) = await ClubAsync();
        var created = await CreatedAsync(manager, clubId);

        factory.Clock.Now = London(Week(0), 19, 30);
        foreach (var refused in new[]
                 {
                     await EditWeekAsync(manager, created.Id, Week(0), With(WeekSettings(), ("courts", 4))),
                     await CancelAsync(manager, created.Id, Week(0)),
                     await UncancelAsync(manager, created.Id, Week(0)),
                     await OpenAsync(manager, created.Id, Week(0)),
                 })
        {
            Assert.Equal(HttpStatusCode.Conflict, refused.StatusCode);
            Assert.Equal("session-started", await ProblemTypeAsync(refused));
        }

        // A change to the Social leaves it as it started.
        (await UpdateAsync(manager, created.Id, With(Settings(), ("courts", 4)))).EnsureSuccessStatusCode();
        Assert.Equal(3, (await SessionAsync(manager, created.Id, Week(0))).Courts.Count);
        Assert.Equal(4, (await SessionAsync(manager, created.Id, Week(1))).Courts.Count);
    }

    [Fact]
    public async Task No_change_puts_a_week_still_to_start_in_the_past()
    {
        var (clubId, manager) = await ClubAsync();
        var created = await CreatedAsync(manager, clubId);
        factory.Clock.Now = London(Week(0), 12, 0);

        // A week's own start that has gone already is refused.
        Assert.Equal(["startTime"], await ErrorKeysAsync(await EditWeekAsync(manager, created.Id, Week(0), With(WeekSettings(), ("startTime", "11:00")))));

        // The Social's is not, but today's week, which it would have started already, keeps what it had.
        (await UpdateAsync(manager, created.Id, With(Settings(), ("startTime", "11:00"), ("endTime", "13:00")))).EnsureSuccessStatusCode();
        var today = await SessionAsync(manager, created.Id, Week(0));
        Assert.Equal((new TimeOnly(19, 0), new TimeOnly(21, 0), SocialSessionStatus.Open), (today.StartTime, today.EndTime, today.Status));
        Assert.Equal(new TimeOnly(11, 0), (await SessionAsync(manager, created.Id, Week(1))).StartTime);

        // It keeps its times, and still follows the rest: it hasn't started.
        factory.Clock.Now = London(Week(0), 12, 5);
        (await UpdateAsync(manager, created.Id, With(Settings(), ("startTime", "11:00"), ("endTime", "13:00"), ("roundMinutes", 30), ("keepScores", true))))
            .EnsureSuccessStatusCode();
        today = await SessionAsync(manager, created.Id, Week(0));
        Assert.Equal((new TimeOnly(19, 0), 30, true), (today.StartTime, today.RoundMinutes, today.KeepScores));
    }

    [Fact]
    public async Task Ending_a_Social_keeps_the_weeks_played_and_drops_the_rest()
    {
        var (clubId, manager) = await ClubAsync();
        var created = await CreatedAsync(manager, clubId);
        factory.Clock.Now = London(Week(0), 21, 0);

        Assert.Equal(HttpStatusCode.NoContent, (await manager.PostAsync($"/socials/{created.Id}/end", null)).StatusCode);

        var social = await SocialAsync(manager, created.Id);
        Assert.Equal((DateTimeOffset?)factory.Clock.Now, social.EndedAt);
        Assert.Null(social.NextSession);
        var upcoming = await SessionsAsync(manager, created.Id);
        Assert.Empty(upcoming.Sessions);
        Assert.Equal(0, upcoming.Page.Total);
        Assert.Equal([Week(0)], (await SessionsAsync(manager, created.Id, "?past=true")).Sessions.Select(s => s.Date));
        Assert.Equal(HttpStatusCode.NotFound, (await manager.GetAsync($"/socials/{created.Id}/sessions/{Iso(Week(1))}")).StatusCode);
        var listed = (await manager.GetFromJsonAsync<GetClubSocialsResponse>($"/clubs/{clubId}/socials"))!.Socials.Single();
        Assert.Equal(((DateTimeOffset?)factory.Clock.Now, (SocialSessionSummary?)null), (listed.EndedAt, listed.NextSession));

        // Nothing about it changes now, and ending it again changes nothing.
        var refused = await UpdateAsync(manager, created.Id, Settings());
        Assert.Equal(HttpStatusCode.Conflict, refused.StatusCode);
        Assert.Equal("social-ended", await ProblemTypeAsync(refused));
        Assert.Equal("social-ended", await ProblemTypeAsync(await EditWeekAsync(manager, created.Id, Week(0), WeekSettings())));
        Assert.Equal(HttpStatusCode.NoContent, (await manager.PostAsync($"/socials/{created.Id}/end", null)).StatusCode);
        Assert.Equal(social.EndedAt, (await SocialAsync(manager, created.Id)).EndedAt);
    }

    [Fact]
    public async Task Ending_a_Social_while_a_week_is_played_keeps_that_week()
    {
        var (clubId, manager) = await ClubAsync();
        var created = await CreatedAsync(manager, clubId);
        factory.Clock.Now = London(Week(0), 19, 30);

        (await manager.PostAsync($"/socials/{created.Id}/end", null)).EnsureSuccessStatusCode();

        Assert.Equal(
            [(Week(0), SocialSessionStatus.Started)],
            (await SessionsAsync(manager, created.Id)).Sessions.Select(s => (s.Date, s.Status)));
    }

    [Fact]
    public async Task A_Socials_weeks_come_a_page_at_a_time()
    {
        var (clubId, manager) = await ClubAsync();
        var created = await CreatedAsync(manager, clubId);
        // Four weeks played.
        factory.Clock.Now = London(Week(3), 22, 0);

        var past = await SessionsAsync(manager, created.Id, "?past=true&limit=2");
        Assert.Equal([Week(3), Week(2)], past.Sessions.Select(s => s.Date));
        Assert.Equal((4, 0, (int?)2), (past.Page.Total, past.Page.Offset, past.Page.Limit));
        Assert.Equal([Week(1), Week(0)], (await SessionsAsync(manager, created.Id, "?past=true&limit=2&offset=2")).Sessions.Select(s => s.Date));

        // To come: four weeks from today, which fit a page (#342).
        var upcoming = await SessionsAsync(manager, created.Id);
        Assert.Equal(Enumerable.Range(4, Social.WeeksAhead).Select(Week), upcoming.Sessions.Select(s => s.Date));
        Assert.Equal((Social.WeeksAhead, (int?)10), (upcoming.Page.Total, upcoming.Page.Limit));

        // Past weeks come ten to a page unless asked, the latest first: one started eleven weeks ago has twelve played
        // tonight. Made back then, as a session lasts 30 days from now.
        factory.Clock.Now = London(Week(-11), 9, 0);
        var older = await CreatedAsync(manager, clubId, Settings("Older Social"));
        factory.Clock.Now = London(Week(0), 22, 0);
        var played = await SessionsAsync(manager, older.Id, "?past=true");
        Assert.Equal(Enumerable.Range(-9, 10).Select(Week).Reverse(), played.Sessions.Select(s => s.Date));
        Assert.Equal((12, (int?)10), (played.Page.Total, played.Page.Limit));

        foreach (var query in new[] { "?limit=0", "?limit=53", "?offset=-1" })
        {
            Assert.Equal(HttpStatusCode.BadRequest, (await manager.GetAsync($"/socials/{created.Id}/sessions{query}")).StatusCode);
        }
    }

    [Fact]
    public async Task Only_a_date_on_its_weekday_from_its_first_to_four_weeks_ahead_is_one_of_its_weeks()
    {
        var (clubId, manager) = await ClubAsync();
        var created = await CreatedAsync(manager, clubId);

        Assert.Equal(HttpStatusCode.OK, (await manager.GetAsync($"/socials/{created.Id}/sessions/{Iso(Week(Social.WeeksAhead))}")).StatusCode);
        foreach (var date in new[] { Today.AddDays(1), Week(-1), Week(Social.WeeksAhead + 1) })
        {
            Assert.Equal(HttpStatusCode.NotFound, (await manager.GetAsync($"/socials/{created.Id}/sessions/{Iso(date)}")).StatusCode);
            Assert.Equal(HttpStatusCode.NotFound, (await CancelAsync(manager, created.Id, date)).StatusCode);
        }
    }

    [Fact]
    public async Task A_week_more_than_four_weeks_ahead_isnt_listed_opened_cancelled_or_changed_until_it_comes_into_range()
    {
        var (clubId, manager) = await ClubAsync();
        var created = await CreatedAsync(manager, clubId);
        var later = Week(Social.WeeksAhead + 1);

        // On its own weekday, today's week and four more (#342).
        Assert.Equal(
            Enumerable.Range(0, Social.WeeksAhead + 1).Select(Week),
            (await SessionsAsync(manager, created.Id)).Sessions.Select(s => s.Date));
        Assert.Equal(HttpStatusCode.NotFound, (await OpenAsync(manager, created.Id, later)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await CancelAsync(manager, created.Id, later)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await UncancelAsync(manager, created.Id, later)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await EditWeekAsync(manager, created.Id, later, With(WeekSettings(), ("courts", 2)))).StatusCode);
        Assert.Equal(0, await InDatabaseAsync(db => db.SocialSessions.CountAsync(r => r.SocialId == created.Id && r.Date == later)));

        // Still not in the last hour of the day before it's four weeks off.
        factory.Clock.Now = London(Week(1).AddDays(-1), 23, 0);
        Assert.Equal(HttpStatusCode.NotFound, (await manager.GetAsync($"/socials/{created.Id}/sessions/{Iso(later)}")).StatusCode);

        // From that day it is, the last of the weeks to come, and it can be opened early.
        factory.Clock.Now = London(Week(1), 9, 0);
        Assert.Equal(later, (await SessionsAsync(manager, created.Id)).Sessions[^1].Date);
        Assert.Equal(HttpStatusCode.NoContent, (await OpenAsync(manager, created.Id, later)).StatusCode);
        Assert.Equal(SocialSessionStatus.Open, await StatusAsync(manager, created.Id, later));
    }

    [Fact]
    public async Task A_weeks_row_saved_past_the_range_is_kept_and_shows_again_once_in_range()
    {
        var (clubId, manager) = await ClubAsync();
        var created = await CreatedAsync(manager, clubId);
        // Cancelled when the weeks ran a year ahead (#342), a week past the range.
        var saved = Week(Social.WeeksAhead + 1);
        await SavedAsync(new SocialSession { SocialId = created.Id, Date = saved, CancelledAt = start, Note = "Off for the county finals." });

        Assert.DoesNotContain(saved, (await SessionsAsync(manager, created.Id)).Sessions.Select(s => s.Date));
        Assert.Equal(HttpStatusCode.NotFound, (await manager.GetAsync($"/socials/{created.Id}/sessions/{Iso(saved)}")).StatusCode);

        // A week on, it's four weeks off: still cancelled, its note kept.
        factory.Clock.Now = London(Week(1), 9, 0);
        var week = await SessionAsync(manager, created.Id, saved);
        Assert.Equal((SocialSessionStatus.Cancelled, "Off for the county finals."), (week.Status, week.Note));
    }

    [Fact]
    public async Task A_longer_round_cant_leave_a_week_saved_past_the_range_shorter_than_one()
    {
        var (clubId, manager) = await ClubAsync();
        var created = await CreatedAsync(manager, clubId);
        // Changed for itself when the weeks ran a year ahead (#342), a week past the range: 19:00 to 19:45.
        var saved = Week(Social.WeeksAhead + 1);
        await SavedAsync(new SocialSession { SocialId = created.Id, Date = saved, StartTime = new(19, 0), EndTime = new(19, 45) });

        // It can't change yet, so the refusal says when it can (#346 review).
        Assert.Equal(HttpStatusCode.NotFound, (await EditWeekAsync(manager, created.Id, saved, WeekSettings())).StatusCode);
        var refused = await UpdateAsync(manager, created.Id, With(Settings(), ("roundMinutes", 60)));
        Assert.Equal(HttpStatusCode.BadRequest, refused.StatusCode);
        Assert.Equal(
            [$"The week of {DayOf(saved)} is shorter than a round. It can change from {DayOf(Week(1))}, four weeks before: until then, pick a shorter round."],
            (await refused.Content.ReadFromJsonAsync<ValidationProblemDetails>())!.Errors["roundMinutes"]);
        Assert.Equal(20, (await SocialAsync(manager, created.Id)).RoundMinutes);

        // From that day its managers change it, then the round.
        factory.Clock.Now = London(Week(1), 9, 0);
        (await EditWeekAsync(manager, created.Id, saved, WeekSettings())).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.NoContent, (await UpdateAsync(manager, created.Id, With(Settings(), ("roundMinutes", 60)))).StatusCode);
    }

    /// <summary>"19 September", as the API's messages say a week.</summary>
    private static string DayOf(DateOnly date) => date.ToString("d MMMM", CultureInfo.GetCultureInfo("en-GB"));

    [Fact]
    public async Task Ending_a_Social_deletes_a_weeks_row_saved_past_the_range()
    {
        var (clubId, manager) = await ClubAsync();
        var created = await CreatedAsync(manager, clubId);
        // Cancelled when the weeks ran a year ahead (#342), a week past the range: still to start, so it goes.
        var saved = Week(Social.WeeksAhead + 1);
        await SavedAsync(new SocialSession { SocialId = created.Id, Date = saved, CancelledAt = start });

        (await manager.PostAsync($"/socials/{created.Id}/end", null)).EnsureSuccessStatusCode();

        Assert.Equal(0, await InDatabaseAsync(db => db.SocialSessions.CountAsync(r => r.SocialId == created.Id && r.Date == saved)));
    }

    /// <summary>Rows written straight to the database, as a week was saved before its range was cut to four weeks.</summary>
    private Task<int> SavedAsync(params object[] rows) =>
        InDatabaseAsync(db =>
        {
            db.AddRange(rows);
            return db.SaveChangesAsync();
        });
}
