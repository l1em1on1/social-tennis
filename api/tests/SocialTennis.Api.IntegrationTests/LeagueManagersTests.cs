using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Auth.Contracts;
using SocialTennis.Api.Features.Clubs.Contracts;
using SocialTennis.Api.Features.Games.Contracts;
using SocialTennis.Api.Features.Leagues.Contracts;
using SocialTennis.Api.Features.Players.Contracts;
using SocialTennis.Api.Features.Users.Contracts;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// League managers (#220, ADR-0034): a role that creates Leagues, and Leagues
/// given to run, which count only with it (#341). Who may call which route is
/// <see cref="ManagerAccessTests"/>'; this is what each gets.
/// </summary>
public class LeagueManagersTests(AuthTestFactory factory) : IClassFixture<AuthTestFactory>
{
    private sealed record Person(HttpClient Client, Guid UserId, Guid PlayerId);

    private async Task<(Guid ClubId, HttpClient Manager)> ClubAsync()
    {
        var admin = await factory.AdminClientAsync();
        var created = await admin.PostAsJsonAsync("/clubs", new { name = $"League Club {Guid.NewGuid():N}" });
        var clubId = (await created.Content.ReadFromJsonAsync<CreateClubResponse>())!.Id;
        return (clubId, await factory.CreateManagerClientAsync(clubId));
    }

    /// <summary>A User with a Player, approved into the Club unless told otherwise.</summary>
    private async Task<Person> MemberAsync(HttpClient manager, Guid clubId, string name, bool approved = true)
    {
        var client = await factory.CreateSignedInClientAsync();
        var created = await client.PostAsJsonAsync("/players", new { name });
        var playerId = (await created.Content.ReadFromJsonAsync<CreatePlayerResponse>())!.Id;
        (await factory.AskToJoinAsync(client, clubId, playerId)).EnsureSuccessStatusCode();
        if (approved)
        {
            (await manager.PutAsync($"/clubs/{clubId}/members/{playerId}/approval", null)).EnsureSuccessStatusCode();
        }

        var me = (await client.GetFromJsonAsync<GetCurrentUserResponse>("/auth/me"))!;
        return new Person(client, me.UserId, playerId);
    }

    private static async Task<HttpResponseMessage> CreateAsync(HttpClient client, Guid clubId, string name = "Winter Singles") =>
        await client.PostAsJsonAsync($"/clubs/{clubId}/leagues", new
        {
            name,
            type = "SinglesMixed",
            structure = "Divisional",
            startDate = "2030-12-01",
            endDate = "2031-03-31",
            stageLength = new { count = 1, unit = "Months" },
            stageRoll = "Manual",
            scoreFormat = new { gamesPerSet = 6, setsPerGame = 1, matchTiebreakDecider = false },
        });

    private static async Task<Guid> LeagueAsync(HttpClient client, Guid clubId, string name = "Winter Singles")
    {
        var created = await CreateAsync(client, clubId, name);
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        return (await created.Content.ReadFromJsonAsync<CreateLeagueResponse>())!.Id;
    }

    private static async Task RoleAsync(HttpClient manager, Guid clubId, Guid userId) =>
        (await manager.PutAsync($"/clubs/{clubId}/league-managers/{userId}", null)).EnsureSuccessStatusCode();

    private static async Task AssignAsync(HttpClient manager, Guid leagueId, Guid userId) =>
        (await manager.PutAsync($"/leagues/{leagueId}/managers/{userId}", null)).EnsureSuccessStatusCode();

    private static async Task<IEnumerable<Guid>> LeagueIdsAsync(HttpClient client, Guid clubId) =>
        (await client.GetFromJsonAsync<GetClubLeaguesResponse>($"/clubs/{clubId}/leagues"))!.Leagues.Select(l => l.Id).Order();

    private static async Task<GetLeagueResponse> LeagueSeenAsync(HttpClient client, Guid leagueId) =>
        (await client.GetFromJsonAsync<GetLeagueResponse>($"/leagues/{leagueId}"))!;

    private static async Task<bool> ManagesAsync(HttpClient client) =>
        (await client.GetFromJsonAsync<GetCurrentUserResponse>("/auth/me"))!.Manages;

    private static async Task<bool> ManagesClubAsync(HttpClient client) =>
        (await client.GetFromJsonAsync<GetCurrentUserResponse>("/auth/me"))!.ManagesClub;

    private static async Task<string?> ProblemTypeAsync(HttpResponseMessage response, HttpStatusCode status)
    {
        Assert.Equal(status, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<ProblemDetails>())!.Type;
    }

    /// <summary>The roles the User holds in the Club, as its managers see them.</summary>
    private static async Task<ClubRoleKind[]> RolesAsync(HttpClient manager, Guid clubId, Guid userId) =>
        (await manager.GetFromJsonAsync<GetClubMembersResponse>($"/clubs/{clubId}/members"))!.Roles
            .Where(r => r.UserId == userId)
            .Select(r => r.Role)
            .Order()
            .ToArray();

    private static async Task<IEnumerable<Guid>> ManagerIdsAsync(HttpClient client, Guid leagueId) =>
        (await LeagueSeenAsync(client, leagueId)).Managers.Select(m => m.UserId);

    private static async Task<GetLeagueAddableManagersResponse> AddableManagersAsync(HttpClient client, Guid leagueId) =>
        (await client.GetFromJsonAsync<GetLeagueAddableManagersResponse>($"/leagues/{leagueId}/addable-managers"))!;

    [Fact]
    public async Task A_League_manager_creates_a_League_runs_it_and_sees_no_other()
    {
        var (clubId, manager) = await ClubAsync();
        var theirs = await LeagueAsync(manager, clubId, "The Club's");
        var lee = await MemberAsync(manager, clubId, "Lee");
        await RoleAsync(manager, clubId, lee.UserId);
        // They run something, and not a Club: nobody is let into one by them.
        Assert.Equal((true, false), (await ManagesAsync(lee.Client), await ManagesClubAsync(lee.Client)));
        Assert.Equal((true, true), (await ManagesAsync(manager), await ManagesClubAsync(manager)));

        var own = await LeagueAsync(lee.Client, clubId, "Lee's");

        Assert.Equal([own], await LeagueIdsAsync(lee.Client, clubId));
        Assert.Equal(new[] { theirs, own }.Order(), await LeagueIdsAsync(manager, clubId));
        Assert.Equal(HttpStatusCode.OK, (await lee.Client.GetAsync($"/leagues/{own}")).StatusCode);
        (await lee.Client.PutAsJsonAsync($"/leagues/{own}", new { name = "Lee's League" })).EnsureSuccessStatusCode();
        // A member of the Club, so they can see there is another League, and not touch it.
        Assert.Equal(HttpStatusCode.Forbidden, (await lee.Client.GetAsync($"/leagues/{theirs}")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await lee.Client.GetAsync($"/clubs/{clubId}/members")).StatusCode);
        // Their own list is all of a Club's that they're given; nothing is said of the rest.
        var club = (await lee.Client.GetFromJsonAsync<GetClubsResponse>("/clubs"))!.Clubs.Single();
        Assert.Equal((clubId, false, true), (club.Id, club.CanManage, club.CanCreateLeagues));
    }

    [Fact]
    public async Task Creating_a_League_gives_a_League_manager_it_and_a_Club_manager_nothing()
    {
        var (clubId, manager) = await ClubAsync();
        var lee = await MemberAsync(manager, clubId, "Lee");
        await RoleAsync(manager, clubId, lee.UserId);

        var byManager = await LeagueSeenAsync(manager, await LeagueAsync(manager, clubId, "Manager's"));
        var byLee = await LeagueSeenAsync(manager, await LeagueAsync(lee.Client, clubId, "Lee's"));
        var byAdmin = await LeagueSeenAsync(manager, await LeagueAsync(await factory.AdminClientAsync(), clubId, "Admin's"));

        Assert.Empty(byManager.Managers);
        Assert.Empty(byAdmin.Managers);
        Assert.Equal([lee.UserId], byLee.Managers.Select(m => m.UserId));
    }

    [Fact]
    public async Task Giving_a_member_a_League_makes_them_a_League_manager_who_runs_that_one_of_the_Clubs()
    {
        var (clubId, manager) = await ClubAsync();
        var (theirs, others) = (await LeagueAsync(manager, clubId, "Theirs"), await LeagueAsync(manager, clubId, "Others"));
        var ada = await MemberAsync(manager, clubId, "Ada");
        Assert.False(await ManagesAsync(ada.Client));
        Assert.Empty(await RolesAsync(manager, clubId, ada.UserId));

        await AssignAsync(manager, theirs, ada.UserId);

        // A League counts only with the role (#341), so giving one gives it.
        Assert.Equal([ClubRoleKind.LeagueManager], await RolesAsync(manager, clubId, ada.UserId));
        Assert.True(await ManagesAsync(ada.Client));
        Assert.Equal([theirs], await LeagueIdsAsync(ada.Client, clubId));
        Assert.Equal(HttpStatusCode.OK, (await ada.Client.GetAsync($"/leagues/{theirs}")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await ada.Client.GetAsync($"/leagues/{others}")).StatusCode);
        Assert.False((await LeagueSeenAsync(ada.Client, theirs)).RunsClub);
        Assert.True((await LeagueSeenAsync(manager, theirs)).RunsClub);
        var club = (await ada.Client.GetFromJsonAsync<GetClubsResponse>("/clubs"))!.Clubs.Single();
        Assert.Equal((false, true), (club.CanManage, club.CanCreateLeagues));
        Assert.Equal(HttpStatusCode.Created, (await CreateAsync(ada.Client, clubId)).StatusCode);

        // Taken back, the role stays.
        (await manager.DeleteAsync($"/leagues/{theirs}/managers/{ada.UserId}")).EnsureSuccessStatusCode();

        Assert.Equal(HttpStatusCode.Forbidden, (await ada.Client.GetAsync($"/leagues/{theirs}")).StatusCode);
        Assert.Equal([ClubRoleKind.LeagueManager], await RolesAsync(manager, clubId, ada.UserId));
    }

    [Fact]
    public async Task An_Admin_giving_a_League_gives_the_role_too_and_a_Club_manager_needs_none()
    {
        var (clubId, manager) = await ClubAsync();
        var admin = await factory.AdminClientAsync();
        var leagueId = await LeagueAsync(manager, clubId);
        var ada = await MemberAsync(manager, clubId, "Ada");
        var boss = await MemberAsync(manager, clubId, "Boss");
        (await admin.PutAsync($"/clubs/{clubId}/managers/{boss.UserId}", null)).EnsureSuccessStatusCode();

        await AssignAsync(admin, leagueId, ada.UserId);
        await AssignAsync(manager, leagueId, boss.UserId);

        Assert.Equal([ClubRoleKind.LeagueManager], await RolesAsync(manager, clubId, ada.UserId));
        // A Club manager's role covers a League manager's, and is the one they hold.
        Assert.Equal([ClubRoleKind.Manager], await RolesAsync(manager, clubId, boss.UserId));
        Assert.Equal([ada.UserId, boss.UserId], await ManagerIdsAsync(manager, leagueId));
    }

    [Fact]
    public async Task A_Leagues_manager_adds_a_League_manager_to_run_it_with_them_and_is_refused_anyone_else()
    {
        var (clubId, manager) = await ClubAsync();
        var leagueId = await LeagueAsync(manager, clubId);
        var ada = await MemberAsync(manager, clubId, "Ada");
        await AssignAsync(manager, leagueId, ada.UserId);
        var lee = await MemberAsync(manager, clubId, "Lee");
        await RoleAsync(manager, clubId, lee.UserId);
        var mo = await MemberAsync(manager, clubId, "Mo");
        var stranger = (await (await factory.CreateSignedInClientAsync()).GetFromJsonAsync<GetCurrentUserResponse>("/auth/me"))!.UserId;

        // A member without the role: refused, and not made a League manager by it.
        Assert.Equal(
            "not-a-league-manager",
            await ProblemTypeAsync(await ada.Client.PutAsync($"/leagues/{leagueId}/managers/{mo.UserId}", null), HttpStatusCode.Conflict));
        Assert.Empty(await RolesAsync(manager, clubId, mo.UserId));
        Assert.Equal(HttpStatusCode.Forbidden, (await mo.Client.GetAsync($"/leagues/{leagueId}")).StatusCode);
        // Nor given the League to wait for the role: made a League manager later, they still don't run it.
        await RoleAsync(manager, clubId, mo.UserId);
        Assert.Equal(HttpStatusCode.Forbidden, (await mo.Client.GetAsync($"/leagues/{leagueId}")).StatusCode);
        Assert.Equal(
            "no-player-in-club",
            await ProblemTypeAsync(await ada.Client.PutAsync($"/leagues/{leagueId}/managers/{stranger}", null), HttpStatusCode.Conflict));

        // A League manager: they run it beside Ada, for when she's away.
        Assert.Equal(HttpStatusCode.NoContent, (await ada.Client.PutAsync($"/leagues/{leagueId}/managers/{lee.UserId}", null)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await ada.Client.PutAsync($"/leagues/{leagueId}/managers/{lee.UserId}", null)).StatusCode);
        Assert.Equal([ada.UserId, lee.UserId], await ManagerIdsAsync(manager, leagueId));
        Assert.Equal(HttpStatusCode.OK, (await lee.Client.GetAsync($"/leagues/{leagueId}")).StatusCode);
        Assert.Equal([ClubRoleKind.LeagueManager], await RolesAsync(manager, clubId, lee.UserId));
    }

    [Fact]
    public async Task A_Leagues_manager_takes_it_from_another_of_its_managers_and_not_from_themselves()
    {
        var (clubId, manager) = await ClubAsync();
        var leagueId = await LeagueAsync(manager, clubId);
        var ada = await MemberAsync(manager, clubId, "Ada");
        var lee = await MemberAsync(manager, clubId, "Lee");
        await AssignAsync(manager, leagueId, ada.UserId);
        await AssignAsync(manager, leagueId, lee.UserId);

        Assert.Equal(
            "self-removal",
            await ProblemTypeAsync(await ada.Client.DeleteAsync($"/leagues/{leagueId}/managers/{ada.UserId}"), HttpStatusCode.Conflict));
        Assert.Equal([ada.UserId, lee.UserId], await ManagerIdsAsync(manager, leagueId));

        Assert.Equal(HttpStatusCode.NoContent, (await ada.Client.DeleteAsync($"/leagues/{leagueId}/managers/{lee.UserId}")).StatusCode);
        Assert.Equal([ada.UserId], await ManagerIdsAsync(manager, leagueId));
        Assert.Equal(HttpStatusCode.Forbidden, (await lee.Client.GetAsync($"/leagues/{leagueId}")).StatusCode);
        // Their role stays: it's a Club manager's to take.
        Assert.Equal([ClubRoleKind.LeagueManager], await RolesAsync(manager, clubId, lee.UserId));

        // A Club manager takes it from anyone, themselves too.
        var boss = await MemberAsync(manager, clubId, "Boss");
        (await (await factory.AdminClientAsync()).PutAsync($"/clubs/{clubId}/managers/{boss.UserId}", null)).EnsureSuccessStatusCode();
        await AssignAsync(boss.Client, leagueId, boss.UserId);
        Assert.Equal(HttpStatusCode.NoContent, (await boss.Client.DeleteAsync($"/leagues/{leagueId}/managers/{boss.UserId}")).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await manager.DeleteAsync($"/leagues/{leagueId}/managers/{ada.UserId}")).StatusCode);
        Assert.Empty(await ManagerIdsAsync(manager, leagueId));
    }

    [Fact]
    public async Task Who_could_run_a_League_is_any_member_for_a_Club_manager_and_its_League_managers_for_its_own()
    {
        var (clubId, manager) = await ClubAsync();
        var leagueId = await LeagueAsync(manager, clubId);
        var ada = await MemberAsync(manager, clubId, "Ada");
        await AssignAsync(manager, leagueId, ada.UserId);
        var lee = await MemberAsync(manager, clubId, "Lee");
        await RoleAsync(manager, clubId, lee.UserId);
        // Lee holds a second Player in the Club: one login, two names.
        var second = (await (await lee.Client.PostAsJsonAsync("/players", new { name = "Junior" })).Content.ReadFromJsonAsync<CreatePlayerResponse>())!.Id;
        (await factory.AskToJoinAsync(lee.Client, clubId, second)).EnsureSuccessStatusCode();
        (await manager.PutAsync($"/clubs/{clubId}/members/{second}/approval", null)).EnsureSuccessStatusCode();
        var mo = await MemberAsync(manager, clubId, "Mo");
        await MemberAsync(manager, clubId, "Waiting", approved: false);
        // A League manager who has left the Club has no Player to be named by, so isn't offered.
        var gone = await MemberAsync(manager, clubId, "Gone");
        await RoleAsync(manager, clubId, gone.UserId);
        (await gone.Client.DeleteAsync($"/players/{gone.PlayerId}/clubs/{clubId}")).EnsureSuccessStatusCode();

        var byClubManager = await AddableManagersAsync(manager, leagueId);
        var byLeaguesManager = await AddableManagersAsync(ada.Client, leagueId);

        // Anyone with a Player in the Club, but who runs it already, with emails: giving it makes them a League manager.
        Assert.Equal(
            [(lee.UserId, "Junior, Lee"), (mo.UserId, "Mo")],
            byClubManager.Managers.Select(m => (m.UserId, string.Join(", ", m.Names))));
        Assert.All(byClubManager.Managers, m => Assert.NotNull(m.Email));
        Assert.Equal(2, byClubManager.Page.Total);
        // Its own manager adds only League managers, by name.
        Assert.Equal(
            [(lee.UserId, "Junior, Lee", (string?)null)],
            byLeaguesManager.Managers.Select(m => (m.UserId, string.Join(", ", m.Names), m.Email)));
    }

    [Fact]
    public async Task Only_someone_with_a_Player_in_the_Club_can_be_given_a_role_or_a_League()
    {
        var (clubId, manager) = await ClubAsync();
        var leagueId = await LeagueAsync(manager, clubId);
        var stranger = (await (await factory.CreateSignedInClientAsync()).GetFromJsonAsync<GetCurrentUserResponse>("/auth/me"))!.UserId;
        // Asking isn't in.
        var waiting = await MemberAsync(manager, clubId, "Waiting", approved: false);

        foreach (var userId in new[] { stranger, waiting.UserId })
        {
            Assert.Equal("no-player-in-club", await ProblemTypeAsync(await manager.PutAsync($"/clubs/{clubId}/league-managers/{userId}", null), HttpStatusCode.Conflict));
            Assert.Equal("no-player-in-club", await ProblemTypeAsync(await manager.PutAsync($"/leagues/{leagueId}/managers/{userId}", null), HttpStatusCode.Conflict));
        }

        Assert.Equal(HttpStatusCode.NotFound, (await manager.PutAsync($"/clubs/{clubId}/league-managers/{Guid.NewGuid()}", null)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await manager.PutAsync($"/leagues/{leagueId}/managers/{Guid.NewGuid()}", null)).StatusCode);
    }

    [Fact]
    public async Task Taking_the_role_takes_their_Leagues_and_giving_it_back_gives_them_back()
    {
        var (clubId, manager) = await ClubAsync();
        var lee = await MemberAsync(manager, clubId, "Lee");
        await RoleAsync(manager, clubId, lee.UserId);
        var own = await LeagueAsync(lee.Client, clubId, "Lee's");
        var given = await LeagueAsync(manager, clubId, "Given");
        await AssignAsync(manager, given, lee.UserId);
        var pia = await MemberAsync(manager, clubId, "Pia");
        (await manager.PutAsync($"/leagues/{given}/participants/{pia.PlayerId}", null)).EnsureSuccessStatusCode();

        (await manager.DeleteAsync($"/clubs/{clubId}/league-managers/{lee.UserId}")).EnsureSuccessStatusCode();

        // A member again (#341): they see their Leagues are there, and don't run them, nor are named as running them.
        Assert.False(await ManagesAsync(lee.Client));
        Assert.Equal(HttpStatusCode.Forbidden, (await lee.Client.GetAsync($"/leagues/{own}")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await lee.Client.GetAsync($"/leagues/{given}")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await CreateAsync(lee.Client, clubId)).StatusCode);
        Assert.Empty(await ManagerIdsAsync(manager, own));
        Assert.Empty((await pia.Client.GetFromJsonAsync<GetLeagueLadderResponse>($"/leagues/{given}/ladder"))!.Managers);

        await RoleAsync(manager, clubId, lee.UserId);

        Assert.Equal(new[] { own, given }.Order(), await LeagueIdsAsync(lee.Client, clubId));
        Assert.Equal([lee.UserId], await ManagerIdsAsync(manager, own));
        Assert.Equal(["Lee"], (await pia.Client.GetFromJsonAsync<GetLeagueLadderResponse>($"/leagues/{given}/ladder"))!.Managers.Select(m => m.Name));

        // Losing a League keeps the role.
        (await manager.DeleteAsync($"/leagues/{own}/managers/{lee.UserId}")).EnsureSuccessStatusCode();

        Assert.Equal([given], await LeagueIdsAsync(lee.Client, clubId));
        Assert.Equal(HttpStatusCode.Created, (await CreateAsync(lee.Client, clubId)).StatusCode);
    }

    [Fact]
    public async Task Someone_who_left_the_Club_whose_role_is_taken_is_told_nothing_of_their_League()
    {
        var (clubId, manager) = await ClubAsync();
        var leagueId = await LeagueAsync(manager, clubId);
        var lee = await MemberAsync(manager, clubId, "Lee");
        await AssignAsync(manager, leagueId, lee.UserId);
        (await lee.Client.DeleteAsync($"/players/{lee.PlayerId}/clubs/{clubId}")).EnsureSuccessStatusCode();
        // The role stays when their Player leaves, and so does the League.
        Assert.Equal(HttpStatusCode.OK, (await lee.Client.GetAsync($"/leagues/{leagueId}")).StatusCode);

        (await manager.DeleteAsync($"/clubs/{clubId}/league-managers/{lee.UserId}")).EnsureSuccessStatusCode();

        // The League given to them is no standing in the Club without the role (#341): an outsider's answer.
        Assert.Equal(HttpStatusCode.NotFound, (await lee.Client.GetAsync($"/leagues/{leagueId}")).StatusCode);
        Assert.False(await ManagesAsync(lee.Client));
    }

    [Fact]
    public async Task A_manager_outranks_a_League_manager_and_the_role_is_one_row()
    {
        var (clubId, manager) = await ClubAsync();
        var lee = await MemberAsync(manager, clubId, "Lee");
        var admin = await factory.AdminClientAsync();
        async Task<ClubRoleKind?> KindAsync() =>
            (await manager.GetFromJsonAsync<GetClubMembersResponse>($"/clubs/{clubId}/members"))!.Roles.SingleOrDefault(r => r.UserId == lee.UserId)?.Role;

        await RoleAsync(manager, clubId, lee.UserId);
        Assert.Equal(ClubRoleKind.LeagueManager, await KindAsync());
        // Made a manager: the role is raised, and a Club manager can't lower it.
        (await admin.PutAsync($"/clubs/{clubId}/managers/{lee.UserId}", null)).EnsureSuccessStatusCode();
        Assert.Equal(ClubRoleKind.Manager, await KindAsync());
        await RoleAsync(manager, clubId, lee.UserId);
        Assert.Equal(ClubRoleKind.Manager, await KindAsync());
        (await manager.DeleteAsync($"/clubs/{clubId}/league-managers/{lee.UserId}")).EnsureSuccessStatusCode();
        Assert.Equal(ClubRoleKind.Manager, await KindAsync());

        // Taking a Club manager's role takes it, and leaves no lesser one behind.
        (await admin.DeleteAsync($"/clubs/{clubId}/managers/{lee.UserId}")).EnsureSuccessStatusCode();
        Assert.Null(await KindAsync());
    }

    [Fact]
    public async Task Removing_a_manager_leaves_a_League_manager_alone()
    {
        var (clubId, manager) = await ClubAsync();
        var lee = await MemberAsync(manager, clubId, "Lee");
        await RoleAsync(manager, clubId, lee.UserId);

        (await (await factory.AdminClientAsync()).DeleteAsync($"/clubs/{clubId}/managers/{lee.UserId}")).EnsureSuccessStatusCode();

        Assert.True(await ManagesAsync(lee.Client));
    }

    [Fact]
    public async Task A_Leagues_managers_are_named_to_its_Players_and_their_emails_shown_to_the_Clubs_managers_alone()
    {
        var (clubId, manager) = await ClubAsync();
        var leagueId = await LeagueAsync(manager, clubId);
        var ada = await MemberAsync(manager, clubId, "Ada");
        var gone = await MemberAsync(manager, clubId, "Gone");
        await AssignAsync(manager, leagueId, ada.UserId);
        await AssignAsync(manager, leagueId, gone.UserId);
        // They keep the League, and asking to be back isn't being in the Club: they have no Player there to be named by.
        (await gone.Client.DeleteAsync($"/players/{gone.PlayerId}/clubs/{clubId}")).EnsureSuccessStatusCode();
        (await factory.AskToJoinAsync(gone.Client, clubId, gone.PlayerId)).EnsureSuccessStatusCode();
        var pia = await MemberAsync(manager, clubId, "Pia");
        (await manager.PutAsync($"/leagues/{leagueId}/participants/{pia.PlayerId}", null)).EnsureSuccessStatusCode();

        var seenByManager = await LeagueSeenAsync(manager, leagueId);
        Assert.Equal(["Ada", null], seenByManager.Managers.Select(m => m.Name));
        Assert.All(seenByManager.Managers, m => Assert.NotNull(m.Email));
        var seenByAda = await LeagueSeenAsync(ada.Client, leagueId);
        Assert.Equal(["Ada", null], seenByAda.Managers.Select(m => m.Name));
        Assert.All(seenByAda.Managers, m => Assert.Null(m.Email));

        // To its Players: names, and nothing else.
        var ladder = (await pia.Client.GetFromJsonAsync<GetLeagueLadderResponse>($"/leagues/{leagueId}/ladder"))!;
        Assert.Equal(["Ada", null], ladder.Managers.Select(m => m.Name));
        Assert.False(ladder.CanManage);
        Assert.True((await ada.Client.GetFromJsonAsync<GetLeagueLadderResponse>($"/leagues/{leagueId}/ladder"))!.CanManage);
        var raw = await pia.Client.GetStringAsync($"/leagues/{leagueId}/ladder");
        Assert.DoesNotContain("@", raw);
    }

    [Fact]
    public async Task A_League_nobody_was_assigned_to_has_no_managers_of_its_own()
    {
        var (clubId, manager) = await ClubAsync();
        var leagueId = await LeagueAsync(manager, clubId);
        var pia = await MemberAsync(manager, clubId, "Pia");
        (await manager.PutAsync($"/leagues/{leagueId}/participants/{pia.PlayerId}", null)).EnsureSuccessStatusCode();

        Assert.Empty((await pia.Client.GetFromJsonAsync<GetLeagueLadderResponse>($"/leagues/{leagueId}/ladder"))!.Managers);
    }

    [Fact]
    public async Task Who_can_be_added_is_every_member_not_in_it_and_only_a_Club_manager_sees_emails()
    {
        var (clubId, manager) = await ClubAsync();
        var leagueId = await LeagueAsync(manager, clubId);
        var ada = await MemberAsync(manager, clubId, "Ada");
        var pia = await MemberAsync(manager, clubId, "Pia");
        await MemberAsync(manager, clubId, "Waiting", approved: false);
        await AssignAsync(manager, leagueId, ada.UserId);
        (await manager.PutAsync($"/leagues/{leagueId}/participants/{pia.PlayerId}", null)).EnsureSuccessStatusCode();

        var byClubManager = (await manager.GetFromJsonAsync<GetAddablePlayersResponse>($"/leagues/{leagueId}/addable-players"))!;
        var byLeagueManager = (await ada.Client.GetFromJsonAsync<GetAddablePlayersResponse>($"/leagues/{leagueId}/addable-players"))!;

        Assert.Equal([ada.PlayerId], byClubManager.Players.Select(p => p.PlayerId));
        Assert.All(byClubManager.Players, p => Assert.NotNull(p.Email));
        Assert.Equal([("Ada", null)], byLeagueManager.Players.Select(p => (p.Name, p.Email)));
        Assert.Equal(1, byClubManager.Page.Total);
    }

    [Fact]
    public async Task Deleting_a_User_takes_their_Leagues_and_their_role()
    {
        var (clubId, manager) = await ClubAsync();
        var lee = await MemberAsync(manager, clubId, "Lee");
        await RoleAsync(manager, clubId, lee.UserId);
        var leagueId = await LeagueAsync(lee.Client, clubId);

        (await (await factory.AdminClientAsync()).DeleteAsync($"/users/{lee.UserId}")).EnsureSuccessStatusCode();

        Assert.Empty((await LeagueSeenAsync(manager, leagueId)).Managers);
        Assert.DoesNotContain((await manager.GetFromJsonAsync<GetClubMembersResponse>($"/clubs/{clubId}/members"))!.Roles, r => r.UserId == lee.UserId);
    }

    [Fact]
    public async Task The_Admins_list_says_who_is_a_manager_and_who_is_a_League_manager()
    {
        var (clubId, manager) = await ClubAsync();
        var lee = await MemberAsync(manager, clubId, "Lee");
        await RoleAsync(manager, clubId, lee.UserId);
        var me = (await lee.Client.GetFromJsonAsync<GetCurrentUserResponse>("/auth/me"))!;

        var listed = (await (await factory.AdminClientAsync())
            .GetFromJsonAsync<GetUsersResponse>($"/users?q={Uri.EscapeDataString(me.Email)}"))!.Users.Single();

        Assert.Equal((clubId, ClubRoleKind.LeagueManager), (listed.Clubs.Single().ClubId, listed.Clubs.Single().Role));
    }
}
