using System.Globalization;
using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Auth.Contracts;
using SocialTennis.Api.Features.Clubs.Contracts;
using SocialTennis.Api.Features.Players.Contracts;
using SocialTennis.Api.Features.Socials.Contracts;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// Socials (ADR-0038): a Club's weekly series, run by its Social managers and its managers, and seen by its
/// members. This file is who does what, and a Social's settings; <c>SocialsTests.Weeks.cs</c> is its weeks. Who may
/// call which route is <see cref="ManagerAccessTests"/>'; this is what each gets.
/// </summary>
public partial class SocialsTests(SocialsTests.Factory factory) : IClassFixture<SocialsTests.Factory>
{
    public sealed class Factory : ClockedTestFactory
    {
        protected override string? OwnDatabase => "tennis_test_socials";
    }

    /// <summary>Each test starts at 00:30 on 11 July in London, on summer time.</summary>
    private readonly DateTimeOffset start = factory.Clock.Now = ClockedTestFactory.Start;

    /// <summary>The Club's today at the start: the clock's 23:30 UTC on 10 July is past midnight in London.</summary>
    private static readonly DateOnly Today = new(ClockedTestFactory.Start.Year, 7, 11);

    private sealed record Person(HttpClient Client, Guid UserId, Guid PlayerId);

    /// <summary>How many courts each Club here has: 1 to 8, Astro and Acrylic by turns, the even ones with lights.</summary>
    private const int ClubCourts = 8;

    /// <summary>A Club with its courts, and a manager of it.</summary>
    private async Task<(Guid ClubId, HttpClient Manager)> ClubAsync()
    {
        var admin = await factory.AdminClientAsync();
        var created = await admin.PostAsJsonAsync("/clubs", new { name = $"Socials Club {Guid.NewGuid():N}" });
        var clubId = (await created.Content.ReadFromJsonAsync<CreateClubResponse>())!.Id;
        var manager = await factory.CreateManagerClientAsync(clubId);
        for (var number = 1; number <= ClubCourts; number++)
        {
            var court = new { number, surface = number % 2 == 1 ? "Astro" : "Acrylic", lights = number % 2 == 0 };
            (await manager.PostAsJsonAsync($"/clubs/{clubId}/courts", court)).EnsureSuccessStatusCode();
        }

        return (clubId, manager);
    }

    /// <summary>The Club's courts by number, as the caller sees them: none if they can't.</summary>
    private static async Task<IReadOnlyList<ClubCourt>> CourtsOfAsync(HttpClient client, Guid clubId)
    {
        var response = await client.GetAsync($"/clubs/{clubId}/courts");
        return response.IsSuccessStatusCode ? (await response.Content.ReadFromJsonAsync<GetClubCourtsResponse>())!.Courts : [];
    }

    /// <summary>The ids of the Club's courts with these numbers, in this order.</summary>
    private static async Task<List<Guid>> CourtIdsAsync(HttpClient client, Guid clubId, params int[] numbers)
    {
        var courts = await CourtsOfAsync(client, clubId);
        return [.. numbers.Select(n => courts.Single(c => c.Number == n).Id)];
    }

    /// <summary>
    /// Settings as these tests write them, with a number of courts (<c>courts</c>), as the API takes them: the ids
    /// of the Club's first courts by number, as many as that. Settings with <c>courtIds</c> of their own go as they are.
    /// </summary>
    private static async Task<Dictionary<string, object?>> WithCourtIdsAsync(HttpClient client, Guid? clubId, Dictionary<string, object?> settings)
    {
        var body = new Dictionary<string, object?>(settings);
        if (body.Remove("courts", out var courts) && courts is int count && !body.ContainsKey("courtIds"))
        {
            var club = clubId is { } id ? await CourtsOfAsync(client, id) : [];
            body["courtIds"] = club.Take(count).Select(c => c.Id).ToList();
        }

        return body;
    }

    /// <summary>The Social's Club, as the caller sees it: none if they can't see the Social.</summary>
    private static async Task<Guid?> ClubOfAsync(HttpClient client, Guid socialId)
    {
        var response = await client.GetAsync($"/socials/{socialId}");
        return response.IsSuccessStatusCode ? (await response.Content.ReadFromJsonAsync<GetSocialResponse>())!.ClubId : null;
    }

    /// <summary>A member with a Player of that name, its gender as they give it, and the Level and Rating a Club manager gives it.</summary>
    private async Task<Person> MemberAsync(
        HttpClient manager, Guid clubId, string name, PlayerGender? gender = null, int? level = null, int? rating = null)
    {
        var client = await factory.CreateSignedInClientAsync();
        var created = await client.PostAsJsonAsync("/players", new { name, gender = gender?.ToString() });
        var playerId = (await created.Content.ReadFromJsonAsync<CreatePlayerResponse>())!.Id;
        (await factory.AskToJoinAsync(client, clubId, playerId)).EnsureSuccessStatusCode();
        (await manager.PutAsync($"/clubs/{clubId}/members/{playerId}/approval", null)).EnsureSuccessStatusCode();
        if (level is not null)
        {
            (await manager.PutAsJsonAsync($"/clubs/{clubId}/members/{playerId}/level", new { level })).EnsureSuccessStatusCode();
        }

        if (rating is not null)
        {
            (await manager.PutAsJsonAsync($"/clubs/{clubId}/members/{playerId}/rating", new { rating })).EnsureSuccessStatusCode();
        }

        var me = (await client.GetFromJsonAsync<GetCurrentUserResponse>("/auth/me"))!;
        return new Person(client, me.UserId, playerId);
    }

    private async Task<Person> SocialManagerAsync(HttpClient manager, Guid clubId, string name)
    {
        var person = await MemberAsync(manager, clubId, name);
        (await manager.PutAsync($"/clubs/{clubId}/social-managers/{person.UserId}", null)).EnsureSuccessStatusCode();
        return person;
    }

    /// <summary>A Social's settings: on the Club's today's weekday, 19:00 to 21:00, three courts, a full redraw.</summary>
    private static Dictionary<string, object?> Settings(string name = "Summer Social", Weekday? weekday = null) => new()
    {
        ["name"] = name,
        ["weekday"] = (weekday ?? Weekdays.Of(Today)).ToString(),
        ["startTime"] = "19:00",
        ["endTime"] = "21:00",
        ["roundMinutes"] = 20,
        ["courts"] = 3,
        ["format"] = "FullRedraw",
        ["riverStart"] = null,
        ["singles"] = "None",
    };

    /// <summary>A week's settings as the Social above has them, to change one or two.</summary>
    private static Dictionary<string, object?> WeekSettings() => new()
    {
        ["startTime"] = "19:00",
        ["endTime"] = "21:00",
        ["courts"] = 3,
        ["format"] = "FullRedraw",
        ["riverStart"] = null,
        ["singles"] = "None",
    };

    private static Dictionary<string, object?> With(Dictionary<string, object?> settings, params (string Key, object? Value)[] changes)
    {
        var changed = new Dictionary<string, object?>(settings);
        foreach (var (key, value) in changes)
        {
            changed[key] = value;
        }

        return changed;
    }

    private static async Task<HttpResponseMessage> CreateAsync(HttpClient client, Guid clubId, Dictionary<string, object?> settings) =>
        await client.PostAsJsonAsync($"/clubs/{clubId}/socials", await WithCourtIdsAsync(client, clubId, settings));

    private static async Task<CreateSocialResponse> CreatedAsync(HttpClient client, Guid clubId, Dictionary<string, object?>? settings = null)
    {
        var response = await CreateAsync(client, clubId, settings ?? Settings());
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<CreateSocialResponse>())!;
    }

    private static async Task<GetSocialResponse> SocialAsync(HttpClient client, Guid socialId) =>
        (await client.GetFromJsonAsync<GetSocialResponse>($"/socials/{socialId}"))!;

    private static async Task<HttpResponseMessage> UpdateAsync(HttpClient client, Guid socialId, Dictionary<string, object?> settings)
    {
        var body = await WithCourtIdsAsync(client, await ClubOfAsync(client, socialId), settings);
        body.Remove("weekday");
        return await client.PutAsJsonAsync($"/socials/{socialId}", body);
    }

    private static async Task<string?> ProblemTypeAsync(HttpResponseMessage response) =>
        (await response.Content.ReadFromJsonAsync<ProblemDetails>())!.Type;

    private static async Task<string[]> ErrorKeysAsync(HttpResponseMessage response)
    {
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        return [.. (await response.Content.ReadFromJsonAsync<ValidationProblemDetails>())!.Errors.Keys];
    }

    private static string Iso(DateOnly date) => date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);

    [Fact]
    public async Task A_Club_manager_creates_a_Social_whose_first_week_is_open_from_the_start()
    {
        var (clubId, manager) = await ClubAsync();

        var response = await CreateAsync(manager, clubId, Settings());
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var created = (await response.Content.ReadFromJsonAsync<CreateSocialResponse>())!;
        Assert.Equal($"/socials/{created.Id}", response.Headers.Location?.OriginalString);
        // Today's 19:00 is still to come where the Club is, so today is its first week.
        Assert.Equal(Today, created.FirstDate);

        var social = await SocialAsync(manager, created.Id);
        Assert.Equal(
            ("Summer Social", Weekdays.Of(Today), new TimeOnly(19, 0), new TimeOnly(21, 0), 20, 3),
            (social.Name, social.Weekday, social.StartTime, social.EndTime, social.RoundMinutes, social.Courts.Count));
        Assert.Equal((SocialFormat.FullRedraw, (RiverStart?)null, SocialSingles.None), (social.Format, social.RiverStart, social.Singles));
        Assert.Equal(((int?)null, (int?)null, (PlayerGender?)null, false), (social.MinLevel, social.MaxLevel, social.Gender, social.KeepScores));
        Assert.Null(social.EndedAt);
        Assert.Equal((Today, SocialSessionStatus.Open), (social.NextSession!.Date, social.NextSession.Status));
        // A Club's manager runs it already, so isn't listed as given it.
        Assert.Empty(social.Managers);
        Assert.True(social.CanManage);
        Assert.True(social.RunsClub);
    }

    [Fact]
    public async Task A_Social_that_would_start_today_once_today_has_passed_starts_next_week()
    {
        var (clubId, manager) = await ClubAsync();
        factory.Clock.Now = London(Today, 19, 30);

        var created = await CreatedAsync(manager, clubId);

        Assert.Equal(Today.AddDays(7), created.FirstDate);
    }

    [Fact]
    public async Task A_Social_is_set_up_with_all_it_needs()
    {
        var (clubId, manager) = await ClubAsync();

        Assert.Equal(["name"], await ErrorKeysAsync(await CreateAsync(manager, clubId, With(Settings(), ("name", " ")))));
        Assert.Equal(["endTime"], await ErrorKeysAsync(await CreateAsync(manager, clubId, With(Settings(), ("endTime", "18:00")))));
        Assert.Equal(["startTime"], await ErrorKeysAsync(await CreateAsync(manager, clubId, With(Settings(), ("startTime", "19:00:30")))));
        Assert.Equal(["roundMinutes"], await ErrorKeysAsync(await CreateAsync(manager, clubId, With(Settings(), ("roundMinutes", 121)))));
        Assert.Equal(["roundMinutes"], await ErrorKeysAsync(await CreateAsync(manager, clubId, With(Settings(), ("roundMinutes", 4)))));
        Assert.Equal(["courtIds"], await ErrorKeysAsync(await CreateAsync(manager, clubId, With(Settings(), ("courts", 0)))));
        Assert.Equal(["riverStart"], await ErrorKeysAsync(await CreateAsync(manager, clubId, With(Settings(), ("format", "UpAndDownTheRiver")))));
        Assert.Equal(["riverStart"], await ErrorKeysAsync(await CreateAsync(manager, clubId, With(Settings(), ("riverStart", "ByLevel")))));
        Assert.Equal(["minLevel"], await ErrorKeysAsync(await CreateAsync(manager, clubId, With(Settings(), ("minLevel", 3)))));
        Assert.Equal(["minLevel"], await ErrorKeysAsync(await CreateAsync(manager, clubId, With(Settings(), ("minLevel", 0), ("maxLevel", 5)))));
        Assert.Equal(["maxLevel"], await ErrorKeysAsync(await CreateAsync(manager, clubId, With(Settings(), ("minLevel", 4), ("maxLevel", 3)))));
        Assert.Equal(["maxLevel"], await ErrorKeysAsync(await CreateAsync(manager, clubId, With(Settings(), ("minLevel", 1), ("maxLevel", 6)))));

        // Every setting there is: a river by level, singles allowed, Levels 3 to 5, women, scores kept.
        var created = await CreatedAsync(manager, clubId, With(
            Settings(),
            ("format", "UpAndDownTheRiver"),
            ("riverStart", "ByLevel"),
            ("singles", "Allowed"),
            ("minLevel", 3),
            ("maxLevel", 5),
            ("gender", "Female"),
            ("keepScores", true)));
        var social = await SocialAsync(manager, created.Id);
        Assert.Equal(
            (SocialFormat.UpAndDownTheRiver, (RiverStart?)RiverStart.ByLevel, SocialSingles.Allowed, (int?)3, (int?)5, (PlayerGender?)PlayerGender.Female, true),
            (social.Format, social.RiverStart, social.Singles, social.MinLevel, social.MaxLevel, social.Gender, social.KeepScores));
    }

    [Fact]
    public async Task A_Social_manager_runs_the_Socials_they_create_and_not_anothers()
    {
        var (clubId, manager) = await ClubAsync();
        var sam = await SocialManagerAsync(manager, clubId, "Sam Social");
        var kim = await SocialManagerAsync(manager, clubId, "Kim Social");

        var sams = await CreatedAsync(sam.Client, clubId, Settings("Sam's Social"));
        var kims = await CreatedAsync(kim.Client, clubId, Settings("Kim's Social"));

        Assert.Equal(HttpStatusCode.NoContent, (await UpdateAsync(sam.Client, sams.Id, Settings("Sam's Tuesday"))).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await UpdateAsync(sam.Client, kims.Id, Settings("Not Sam's"))).StatusCode);
        // The Club's manager runs every one.
        Assert.Equal(HttpStatusCode.NoContent, (await UpdateAsync(manager, kims.Id, Settings("Kim's Tuesday"))).StatusCode);

        var list = (await sam.Client.GetFromJsonAsync<GetClubSocialsResponse>($"/clubs/{clubId}/socials"))!;
        Assert.Equal(
            [("Kim's Tuesday", false), ("Sam's Tuesday", true)],
            list.Socials.Select(s => (s.Name, s.CanManage)).OrderBy(s => s.Name));
        Assert.Equal(2, list.Page.Total);

        // Who runs it, by name; the email only to the Club's manager, who gives and takes it.
        var seen = await SocialAsync(kim.Client, sams.Id);
        Assert.Equal([(sam.UserId, "Sam Social", (string?)null)], seen.Managers.Select(m => (m.UserId, m.Name, m.Email)));
        Assert.False(seen.CanManage);
        Assert.False(seen.RunsClub);
        var managed = await SocialAsync(manager, sams.Id);
        Assert.NotNull(Assert.Single(managed.Managers).Email);
    }

    [Fact]
    public async Task A_Club_manager_gives_a_Social_to_a_Social_manager_and_takes_it_back()
    {
        var (clubId, manager) = await ClubAsync();
        var kim = await SocialManagerAsync(manager, clubId, "Kim Social");
        var mo = await MemberAsync(manager, clubId, "Mo Member");
        var created = await CreatedAsync(manager, clubId);

        Assert.Equal(HttpStatusCode.Forbidden, (await UpdateAsync(kim.Client, created.Id, Settings())).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await manager.PutAsync($"/socials/{created.Id}/managers/{kim.UserId}", null)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await UpdateAsync(kim.Client, created.Id, Settings())).StatusCode);
        // Again: nothing changes.
        Assert.Equal(HttpStatusCode.NoContent, (await manager.PutAsync($"/socials/{created.Id}/managers/{kim.UserId}", null)).StatusCode);
        Assert.Equal([kim.UserId], (await SocialAsync(manager, created.Id)).Managers.Select(m => m.UserId));

        Assert.Equal(HttpStatusCode.NoContent, (await manager.DeleteAsync($"/socials/{created.Id}/managers/{kim.UserId}")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await UpdateAsync(kim.Client, created.Id, Settings())).StatusCode);
        Assert.Empty((await SocialAsync(manager, created.Id)).Managers);
        Assert.Equal(HttpStatusCode.NoContent, (await manager.DeleteAsync($"/socials/{created.Id}/managers/{kim.UserId}")).StatusCode);

        // Only to a Social manager: a member is made one first.
        var refused = await manager.PutAsync($"/socials/{created.Id}/managers/{mo.UserId}", null);
        Assert.Equal(HttpStatusCode.Conflict, refused.StatusCode);
        Assert.Equal("not-a-social-manager", await ProblemTypeAsync(refused));
        Assert.Equal(HttpStatusCode.NotFound, (await manager.PutAsync($"/socials/{created.Id}/managers/{Guid.NewGuid()}", null)).StatusCode);

        // A Club's manager runs it already: giving it to one changes nothing.
        var other = await factory.CreateManagerClientAsync(clubId);
        var otherId = (await other.GetFromJsonAsync<GetCurrentUserResponse>("/auth/me"))!.UserId;
        Assert.Equal(HttpStatusCode.NoContent, (await manager.PutAsync($"/socials/{created.Id}/managers/{otherId}", null)).StatusCode);
        Assert.Empty((await SocialAsync(manager, created.Id)).Managers);
    }

    [Fact]
    public async Task A_Socials_manager_gives_it_to_another_Social_manager_and_is_refused_anyone_else()
    {
        var (clubId, manager) = await ClubAsync();
        var sam = await SocialManagerAsync(manager, clubId, "Sam Social");
        var kim = await SocialManagerAsync(manager, clubId, "Kim Social");
        var mo = await MemberAsync(manager, clubId, "Mo Member");
        var created = await CreatedAsync(sam.Client, clubId);

        // A member without the role: refused, and not made a Social manager by it.
        var refused = await sam.Client.PutAsync($"/socials/{created.Id}/managers/{mo.UserId}", null);
        Assert.Equal(HttpStatusCode.Conflict, refused.StatusCode);
        Assert.Equal("not-a-social-manager", await ProblemTypeAsync(refused));
        var roles = (await manager.GetClubAsync(clubId)).Roles;
        Assert.DoesNotContain(roles, r => r.UserId == mo.UserId);
        Assert.False((await SocialAsync(mo.Client, created.Id)).CanManage);
        // Nor given the Social to wait for the role: made a Social manager later, they still don't run it.
        (await manager.PutAsync($"/clubs/{clubId}/social-managers/{mo.UserId}", null)).EnsureSuccessStatusCode();
        Assert.False((await SocialAsync(mo.Client, created.Id)).CanManage);

        // Another Social manager: they run it beside Sam, for when Sam's away.
        Assert.Equal(HttpStatusCode.NoContent, (await sam.Client.PutAsync($"/socials/{created.Id}/managers/{kim.UserId}", null)).StatusCode);
        Assert.Equal(new[] { sam.UserId, kim.UserId }.Order(), (await SocialAsync(manager, created.Id)).Managers.Select(m => m.UserId).Order());
        Assert.Equal(HttpStatusCode.NoContent, (await UpdateAsync(kim.Client, created.Id, Settings("Kim's Night"))).StatusCode);
        // They see who runs it by name, never an email, and don't run the Club.
        var seen = await SocialAsync(kim.Client, created.Id);
        Assert.Equal((true, false), (seen.CanManage, seen.RunsClub));
        Assert.All(seen.Managers, m => Assert.Null(m.Email));
    }

    [Fact]
    public async Task A_Socials_manager_takes_it_from_another_of_its_managers_and_not_from_themselves()
    {
        var (clubId, manager) = await ClubAsync();
        var sam = await SocialManagerAsync(manager, clubId, "Sam Social");
        var kim = await SocialManagerAsync(manager, clubId, "Kim Social");
        var created = await CreatedAsync(sam.Client, clubId);
        (await sam.Client.PutAsync($"/socials/{created.Id}/managers/{kim.UserId}", null)).EnsureSuccessStatusCode();

        var own = await kim.Client.DeleteAsync($"/socials/{created.Id}/managers/{kim.UserId}");
        Assert.Equal(HttpStatusCode.Conflict, own.StatusCode);
        Assert.Equal("self-removal", await ProblemTypeAsync(own));
        Assert.Equal(new[] { sam.UserId, kim.UserId }.Order(), (await SocialAsync(manager, created.Id)).Managers.Select(m => m.UserId).Order());

        Assert.Equal(HttpStatusCode.NoContent, (await kim.Client.DeleteAsync($"/socials/{created.Id}/managers/{sam.UserId}")).StatusCode);
        Assert.Equal([kim.UserId], (await SocialAsync(manager, created.Id)).Managers.Select(m => m.UserId));
        Assert.Equal(HttpStatusCode.Forbidden, (await UpdateAsync(sam.Client, created.Id, Settings())).StatusCode);

        // A Club manager takes it from anyone.
        Assert.Equal(HttpStatusCode.NoContent, (await manager.DeleteAsync($"/socials/{created.Id}/managers/{kim.UserId}")).StatusCode);
        Assert.Empty((await SocialAsync(manager, created.Id)).Managers);
    }

    [Fact]
    public async Task Who_could_run_a_Social_is_its_Clubs_Social_managers_who_dont_yet_with_emails_for_a_Club_manager()
    {
        var (clubId, manager) = await ClubAsync();
        var sam = await SocialManagerAsync(manager, clubId, "Sam Social");
        var kim = await SocialManagerAsync(manager, clubId, "Kim Social");
        await MemberAsync(manager, clubId, "Mo Member");
        // A Social manager who has left the Club has no Player to be named by, so isn't offered.
        var gone = await SocialManagerAsync(manager, clubId, "Gone Social");
        (await gone.Client.DeleteAsync($"/players/{gone.PlayerId}/clubs/{clubId}")).EnsureSuccessStatusCode();
        var created = await CreatedAsync(sam.Client, clubId);

        var byClubManager = (await manager.GetFromJsonAsync<GetSocialAddableManagersResponse>($"/socials/{created.Id}/addable-managers"))!;
        var bySam = (await sam.Client.GetFromJsonAsync<GetSocialAddableManagersResponse>($"/socials/{created.Id}/addable-managers"))!;

        Assert.Equal([(kim.UserId, "Kim Social")], byClubManager.Managers.Select(m => (m.UserId, string.Join(", ", m.Names))));
        Assert.NotNull(Assert.Single(byClubManager.Managers).Email);
        Assert.Equal(1, byClubManager.Page.Total);
        Assert.Equal([(kim.UserId, "Kim Social", (string?)null)], bySam.Managers.Select(m => (m.UserId, string.Join(", ", m.Names), m.Email)));
    }

    [Fact]
    public async Task Taking_the_role_takes_the_Socials_it_ran_and_giving_it_back_gives_them_back()
    {
        var (clubId, manager) = await ClubAsync();
        var sam = await SocialManagerAsync(manager, clubId, "Sam Social");
        var created = await CreatedAsync(sam.Client, clubId);

        (await manager.DeleteAsync($"/clubs/{clubId}/social-managers/{sam.UserId}")).EnsureSuccessStatusCode();
        // A member again: they see it, and don't run it.
        Assert.Equal(HttpStatusCode.Forbidden, (await UpdateAsync(sam.Client, created.Id, Settings())).StatusCode);
        Assert.False((await SocialAsync(sam.Client, created.Id)).CanManage);
        Assert.Empty((await SocialAsync(manager, created.Id)).Managers);
        Assert.False((await sam.Client.GetFromJsonAsync<GetCurrentUserResponse>("/auth/me"))!.ManagesSocials);

        (await manager.PutAsync($"/clubs/{clubId}/social-managers/{sam.UserId}", null)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.NoContent, (await UpdateAsync(sam.Client, created.Id, Settings())).StatusCode);
    }

    [Fact]
    public async Task A_Social_manager_made_a_Club_manager_and_then_not_runs_nothing_until_given_the_role_again()
    {
        var (clubId, manager) = await ClubAsync();
        var admin = await factory.AdminClientAsync();
        var sam = await SocialManagerAsync(manager, clubId, "Sam Social");
        var created = await CreatedAsync(sam.Client, clubId);

        // A Club manager holds that one role, and runs every Social.
        (await admin.PutAsync($"/clubs/{clubId}/managers/{sam.UserId}", null)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.NoContent, (await UpdateAsync(sam.Client, created.Id, Settings())).StatusCode);

        // Taking it leaves no role behind, so nothing to run.
        (await admin.DeleteAsync($"/clubs/{clubId}/managers/{sam.UserId}")).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Forbidden, (await UpdateAsync(sam.Client, created.Id, Settings())).StatusCode);

        // The Social they created is theirs again with the role.
        (await manager.PutAsync($"/clubs/{clubId}/social-managers/{sam.UserId}", null)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.NoContent, (await UpdateAsync(sam.Client, created.Id, Settings())).StatusCode);
    }

    [Fact]
    public async Task Deleting_a_User_who_runs_a_Social_keeps_the_Social()
    {
        var (clubId, manager) = await ClubAsync();
        var sam = await SocialManagerAsync(manager, clubId, "Sam Social");
        var created = await CreatedAsync(sam.Client, clubId);

        Assert.Equal(HttpStatusCode.NoContent, (await (await factory.AdminClientAsync()).DeleteAsync($"/users/{sam.UserId}")).StatusCode);

        var social = await SocialAsync(manager, created.Id);
        Assert.Equal("Summer Social", social.Name);
        Assert.Empty(social.Managers);
    }

    [Fact]
    public async Task Members_see_every_Social_who_its_for_and_its_next_week()
    {
        var (clubId, manager) = await ClubAsync();
        var mo = await MemberAsync(manager, clubId, "Mo Member");
        var ladies = await CreatedAsync(manager, clubId, With(Settings("Ladies' Night"), ("minLevel", 3), ("maxLevel", 5), ("gender", "Female")));
        await CreatedAsync(manager, clubId, Settings("Anyone's Night"));

        var list = (await mo.Client.GetFromJsonAsync<GetClubSocialsResponse>($"/clubs/{clubId}/socials"))!;
        Assert.Equal(["Anyone's Night", "Ladies' Night"], list.Socials.Select(s => s.Name).Order());
        var seen = list.Socials.Single(s => s.Id == ladies.Id);
        Assert.Equal(((int?)3, (int?)5, (PlayerGender?)PlayerGender.Female), (seen.MinLevel, seen.MaxLevel, seen.Gender));
        Assert.Equal((Today, SocialSessionStatus.Open), (seen.NextSession!.Date, seen.NextSession.Status));
        Assert.All(list.Socials, s => Assert.False(s.CanManage));

        var social = await SocialAsync(mo.Client, ladies.Id);
        Assert.False(social.CanManage);
        Assert.False(social.RunsClub);
        Assert.Equal(HttpStatusCode.OK, (await mo.Client.GetAsync($"/socials/{ladies.Id}/sessions?past=true")).StatusCode);
        Assert.False((await mo.Client.GetFromJsonAsync<GetSocialSessionResponse>($"/socials/{ladies.Id}/sessions/{Iso(Today)}"))!.CanManage);

        Assert.Equal(HttpStatusCode.Forbidden, (await UpdateAsync(mo.Client, ladies.Id, Settings())).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await CreateAsync(mo.Client, clubId, Settings())).StatusCode);

        // Someone in no Club of its is told nothing is there.
        var outsider = await factory.CreateSignedInClientAsync();
        Assert.Equal(HttpStatusCode.NotFound, (await outsider.GetAsync($"/socials/{ladies.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await outsider.GetAsync($"/clubs/{clubId}/socials")).StatusCode);
    }

    [Fact]
    public async Task A_Clubs_Socials_come_running_by_day_start_and_name_then_ended_the_latest_first()
    {
        var (clubId, manager) = await ClubAsync();
        // Each name sorts before the one it follows, so the day and the start must come first.
        await CreatedAsync(manager, clubId, Settings("Any Tuesday", Weekday.Tuesday));
        await CreatedAsync(manager, clubId, With(Settings("Late Monday", Weekday.Monday), ("startTime", "20:00"), ("endTime", "22:00")));
        await CreatedAsync(manager, clubId, Settings("Monday B", Weekday.Monday));
        await CreatedAsync(manager, clubId, Settings("Monday A", Weekday.Monday));
        // The one ended last comes first, though its day is later.
        var endedFirst = await CreatedAsync(manager, clubId, Settings("Ended First", Weekday.Monday));
        var endedLast = await CreatedAsync(manager, clubId, Settings("Ended Last", Weekday.Sunday));
        factory.Clock.Now = London(Today, 10, 0);
        (await manager.PostAsync($"/socials/{endedFirst.Id}/end", null)).EnsureSuccessStatusCode();
        factory.Clock.Now = London(Today, 11, 0);
        (await manager.PostAsync($"/socials/{endedLast.Id}/end", null)).EnsureSuccessStatusCode();

        var list = (await manager.GetFromJsonAsync<GetClubSocialsResponse>($"/clubs/{clubId}/socials"))!;

        Assert.Equal(
            ["Monday A", "Monday B", "Late Monday", "Any Tuesday", "Ended Last", "Ended First"],
            list.Socials.Select(s => s.Name));
    }

    [Fact]
    public async Task A_League_manager_who_isnt_a_Social_manager_gets_nothing_new()
    {
        var (clubId, manager) = await ClubAsync();
        var lee = await MemberAsync(manager, clubId, "Lee League");
        (await manager.PutAsync($"/clubs/{clubId}/league-managers/{lee.UserId}", null)).EnsureSuccessStatusCode();
        var created = await CreatedAsync(manager, clubId);

        var me = (await lee.Client.GetFromJsonAsync<GetCurrentUserResponse>("/auth/me"))!;
        Assert.True(me.Manages);
        Assert.False(me.ManagesSocials);
        Assert.False(Assert.Single((await lee.Client.GetFromJsonAsync<GetClubsResponse>("/clubs"))!.Clubs).CanCreateSocials);
        Assert.Equal(HttpStatusCode.Forbidden, (await CreateAsync(lee.Client, clubId, Settings())).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await UpdateAsync(lee.Client, created.Id, Settings())).StatusCode);
        // As a member, they see the Club's Socials as any member does.
        Assert.False((await SocialAsync(lee.Client, created.Id)).CanManage);
    }

    [Fact]
    public async Task A_Club_manager_and_a_Social_manager_are_told_they_run_Socials_and_a_member_isnt()
    {
        var (clubId, manager) = await ClubAsync();
        var sam = await SocialManagerAsync(manager, clubId, "Sam Social");
        var mo = await MemberAsync(manager, clubId, "Mo Member");

        Assert.True((await manager.GetFromJsonAsync<GetCurrentUserResponse>("/auth/me"))!.ManagesSocials);
        Assert.True((await manager.GetFromJsonAsync<GetClubsResponse>("/clubs"))!.Clubs.Single(c => c.Id == clubId).CanCreateSocials);
        Assert.True((await sam.Client.GetFromJsonAsync<GetCurrentUserResponse>("/auth/me"))!.ManagesSocials);
        Assert.False((await mo.Client.GetFromJsonAsync<GetCurrentUserResponse>("/auth/me"))!.ManagesSocials);
    }
}
