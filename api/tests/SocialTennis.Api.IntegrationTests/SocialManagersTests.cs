using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Auth.Contracts;
using SocialTennis.Api.Features.Clubs.Contracts;
using SocialTennis.Api.Features.Leagues.Contracts;
using SocialTennis.Api.Features.Players.Contracts;
using SocialTennis.Api.Features.Users.Contracts;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// Social managers (#15, ADR-0038): a Club role beside League manager, which a Club's managers give and take. It runs
/// the Socials its holder creates or is given (<see cref="SocialsTests"/>), and nothing of the Club's Leagues or
/// members. Who may call which route is <see cref="ManagerAccessTests"/>'; this is what each gets.
/// </summary>
public class SocialManagersTests(AuthTestFactory factory) : IClassFixture<AuthTestFactory>
{
    private sealed record Person(HttpClient Client, Guid UserId, Guid PlayerId);

    private async Task<(Guid ClubId, HttpClient Manager)> ClubAsync()
    {
        var admin = await factory.AdminClientAsync();
        var created = await admin.PostAsJsonAsync("/clubs", new { name = $"Social Club {Guid.NewGuid():N}" });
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

    private static Task<HttpResponseMessage> SocialAsync(HttpClient manager, Guid clubId, Guid userId) =>
        manager.PutAsync($"/clubs/{clubId}/social-managers/{userId}", null);

    private static Task<HttpResponseMessage> LeagueRoleAsync(HttpClient manager, Guid clubId, Guid userId) =>
        manager.PutAsync($"/clubs/{clubId}/league-managers/{userId}", null);

    /// <summary>The roles the User holds in the Club, as its managers see them.</summary>
    private static async Task<ClubRoleKind[]> RolesAsync(HttpClient manager, Guid clubId, Guid userId) =>
        (await manager.GetFromJsonAsync<GetClubMembersResponse>($"/clubs/{clubId}/members"))!.Roles
            .Where(r => r.UserId == userId)
            .Select(r => r.Role)
            .Order()
            .ToArray();

    [Fact]
    public async Task A_Club_manager_makes_a_member_a_Social_manager_and_takes_it_back()
    {
        var (clubId, manager) = await ClubAsync();
        var sam = await MemberAsync(manager, clubId, "Sam");

        Assert.Equal(HttpStatusCode.NoContent, (await SocialAsync(manager, clubId, sam.UserId)).StatusCode);
        Assert.Equal([ClubRoleKind.SocialManager], await RolesAsync(manager, clubId, sam.UserId));
        // Again: nothing changes, and it is still one role.
        Assert.Equal(HttpStatusCode.NoContent, (await SocialAsync(manager, clubId, sam.UserId)).StatusCode);
        Assert.Equal([ClubRoleKind.SocialManager], await RolesAsync(manager, clubId, sam.UserId));

        Assert.Equal(HttpStatusCode.NoContent, (await manager.DeleteAsync($"/clubs/{clubId}/social-managers/{sam.UserId}")).StatusCode);
        Assert.Empty(await RolesAsync(manager, clubId, sam.UserId));
        Assert.Equal(HttpStatusCode.NoContent, (await manager.DeleteAsync($"/clubs/{clubId}/social-managers/{sam.UserId}")).StatusCode);
    }

    [Fact]
    public async Task Someone_can_be_a_League_manager_and_a_Social_manager_at_once()
    {
        var (clubId, manager) = await ClubAsync();
        var lee = await MemberAsync(manager, clubId, "Lee");

        (await LeagueRoleAsync(manager, clubId, lee.UserId)).EnsureSuccessStatusCode();
        (await SocialAsync(manager, clubId, lee.UserId)).EnsureSuccessStatusCode();
        Assert.Equal([ClubRoleKind.LeagueManager, ClubRoleKind.SocialManager], await RolesAsync(manager, clubId, lee.UserId));

        // Each is taken on its own.
        (await manager.DeleteAsync($"/clubs/{clubId}/league-managers/{lee.UserId}")).EnsureSuccessStatusCode();
        Assert.Equal([ClubRoleKind.SocialManager], await RolesAsync(manager, clubId, lee.UserId));
        (await LeagueRoleAsync(manager, clubId, lee.UserId)).EnsureSuccessStatusCode();
        (await manager.DeleteAsync($"/clubs/{clubId}/social-managers/{lee.UserId}")).EnsureSuccessStatusCode();
        Assert.Equal([ClubRoleKind.LeagueManager], await RolesAsync(manager, clubId, lee.UserId));
    }

    [Fact]
    public async Task A_League_manager_who_is_a_Social_manager_too_still_creates_Leagues()
    {
        var (clubId, manager) = await ClubAsync();
        var lee = await MemberAsync(manager, clubId, "Lee");
        (await SocialAsync(manager, clubId, lee.UserId)).EnsureSuccessStatusCode();
        (await LeagueRoleAsync(manager, clubId, lee.UserId)).EnsureSuccessStatusCode();

        var me = (await lee.Client.GetFromJsonAsync<GetCurrentUserResponse>("/auth/me"))!;
        Assert.True(me.Manages);
        var created = await lee.Client.PostAsJsonAsync($"/clubs/{clubId}/leagues", new
        {
            name = "Winter Singles",
            type = "SinglesMixed",
            structure = "Divisional",
            startDate = "2030-12-01",
            endDate = "2031-03-31",
            stageLength = new { count = 1, unit = "Months" },
            stageRoll = "Manual",
            scoreFormat = new { gamesPerSet = 6, setsPerGame = 1, matchTiebreakDecider = false },
        });
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
    }

    [Fact]
    public async Task A_Club_manager_covers_both_roles_and_leaves_neither_behind()
    {
        var (clubId, manager) = await ClubAsync();
        var lee = await MemberAsync(manager, clubId, "Lee");
        var admin = await factory.AdminClientAsync();
        (await LeagueRoleAsync(manager, clubId, lee.UserId)).EnsureSuccessStatusCode();
        (await SocialAsync(manager, clubId, lee.UserId)).EnsureSuccessStatusCode();

        // Made a manager of the Club: that one role, which a Club manager can't lower.
        (await admin.PutAsync($"/clubs/{clubId}/managers/{lee.UserId}", null)).EnsureSuccessStatusCode();
        Assert.Equal([ClubRoleKind.Manager], await RolesAsync(manager, clubId, lee.UserId));
        (await SocialAsync(manager, clubId, lee.UserId)).EnsureSuccessStatusCode();
        (await LeagueRoleAsync(manager, clubId, lee.UserId)).EnsureSuccessStatusCode();
        Assert.Equal([ClubRoleKind.Manager], await RolesAsync(manager, clubId, lee.UserId));
        (await manager.DeleteAsync($"/clubs/{clubId}/social-managers/{lee.UserId}")).EnsureSuccessStatusCode();
        Assert.Equal([ClubRoleKind.Manager], await RolesAsync(manager, clubId, lee.UserId));

        // Taking it leaves no lesser role behind.
        (await admin.DeleteAsync($"/clubs/{clubId}/managers/{lee.UserId}")).EnsureSuccessStatusCode();
        Assert.Empty(await RolesAsync(manager, clubId, lee.UserId));
    }

    [Fact]
    public async Task Only_someone_with_a_Player_in_the_Club_can_be_a_Social_manager()
    {
        var (clubId, manager) = await ClubAsync();
        var stranger = (await (await factory.CreateSignedInClientAsync()).GetFromJsonAsync<GetCurrentUserResponse>("/auth/me"))!.UserId;
        // Asking isn't in.
        var waiting = await MemberAsync(manager, clubId, "Waiting", approved: false);

        foreach (var userId in new[] { stranger, waiting.UserId })
        {
            var response = await SocialAsync(manager, clubId, userId);
            Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
            Assert.Equal("no-player-in-club", (await response.Content.ReadFromJsonAsync<ProblemDetails>())!.Type);
        }

        Assert.Equal(HttpStatusCode.NotFound, (await SocialAsync(manager, clubId, Guid.NewGuid())).StatusCode);
    }

    [Fact]
    public async Task The_role_runs_Socials_and_nothing_of_the_Leagues_or_the_members()
    {
        var (clubId, manager) = await ClubAsync();
        var sam = await MemberAsync(manager, clubId, "Sam");
        var other = await MemberAsync(manager, clubId, "Other");
        (await SocialAsync(manager, clubId, sam.UserId)).EnsureSuccessStatusCode();

        // The web learns the role where it learns the others (#15): Manage shows Leagues only to whoever runs one.
        var me = (await sam.Client.GetFromJsonAsync<GetCurrentUserResponse>("/auth/me"))!;
        Assert.False(me.Manages);
        Assert.False(me.ManagesClub);
        Assert.True(me.ManagesSocials);
        var club = Assert.Single((await sam.Client.GetFromJsonAsync<GetClubsResponse>("/clubs"))!.Clubs);
        Assert.Equal((clubId, false, false, true), (club.Id, club.CanManage, club.CanCreateLeagues, club.CanCreateSocials));
        Assert.Empty((await sam.Client.GetFromJsonAsync<GetClubLeaguesResponse>($"/clubs/{clubId}/leagues"))!.Leagues);
        Assert.Equal(HttpStatusCode.Forbidden, (await sam.Client.GetAsync($"/clubs/{clubId}/members")).StatusCode);
        Assert.Equal(
            HttpStatusCode.Forbidden,
            (await sam.Client.PostAsJsonAsync($"/clubs/{clubId}/leagues", new { name = "Not Mine" })).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await SocialAsync(sam.Client, clubId, other.UserId)).StatusCode);
        Assert.Equal(
            HttpStatusCode.Forbidden,
            (await sam.Client.PutAsJsonAsync($"/clubs/{clubId}/members/{other.PlayerId}/level", new { level = 3 })).StatusCode);
        Assert.Equal(
            HttpStatusCode.Forbidden,
            (await sam.Client.PutAsJsonAsync($"/players/{other.PlayerId}/rating", new { rating = 3 })).StatusCode);
    }

    [Fact]
    public async Task Deleting_a_User_takes_their_Social_manager_role()
    {
        var (clubId, manager) = await ClubAsync();
        var sam = await MemberAsync(manager, clubId, "Sam");
        (await SocialAsync(manager, clubId, sam.UserId)).EnsureSuccessStatusCode();
        (await LeagueRoleAsync(manager, clubId, sam.UserId)).EnsureSuccessStatusCode();

        (await (await factory.AdminClientAsync()).DeleteAsync($"/users/{sam.UserId}")).EnsureSuccessStatusCode();

        Assert.Empty(await RolesAsync(manager, clubId, sam.UserId));
    }

    [Fact]
    public async Task The_Admins_list_names_each_role_someone_holds_in_a_Club()
    {
        var (clubId, manager) = await ClubAsync();
        var lee = await MemberAsync(manager, clubId, "Lee");
        (await SocialAsync(manager, clubId, lee.UserId)).EnsureSuccessStatusCode();
        (await LeagueRoleAsync(manager, clubId, lee.UserId)).EnsureSuccessStatusCode();
        var me = (await lee.Client.GetFromJsonAsync<GetCurrentUserResponse>("/auth/me"))!;

        var listed = (await (await factory.AdminClientAsync())
            .GetFromJsonAsync<GetUsersResponse>($"/users?q={Uri.EscapeDataString(me.Email)}"))!.Users.Single();

        Assert.Equal(
            [(clubId, ClubRoleKind.LeagueManager), (clubId, ClubRoleKind.SocialManager)],
            listed.Clubs.Select(c => (c.ClubId, c.Role)).OrderBy(c => c.Role));
    }
}
