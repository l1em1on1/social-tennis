using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Auth.Contracts;
using SocialTennis.Api.Features.Clubs.Contracts;
using SocialTennis.Api.Features.Players.Contracts;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// A Club as its managers read it: its numbers, who is asking to join
/// and who has a role, then its members a page at a time, searched and
/// filtered, and the emails it has pre-approved. Each test has a Club of its own.
/// </summary>
public class ClubMembersTests(AuthTestFactory factory) : IClassFixture<AuthTestFactory>
{
    private async Task<(Guid ClubId, HttpClient Manager)> ClubAsync()
    {
        var admin = await factory.AdminClientAsync();
        var clubId = (await (await admin.PostAsJsonAsync("/clubs", new { name = $"Members {Guid.NewGuid():N}" }))
            .Content.ReadFromJsonAsync<CreateClubResponse>())!.Id;
        return (clubId, await factory.CreateManagerClientAsync(clubId));
    }

    private static string AnEmail(string who) => $"{who}-{Guid.NewGuid():N}@example.test";

    /// <summary>A member, added by the Club's manager by name and email.</summary>
    private static async Task<Guid> AddAsync(HttpClient manager, Guid clubId, string name, string? email = null)
    {
        var response = await manager.PostAsJsonAsync($"/clubs/{clubId}/players", new { name, email = email ?? AnEmail("member") });
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<AddClubPlayerResponse>())!.PlayerId;
    }

    /// <summary>Someone who signed up by themselves, with a Gender: only a Player's holder gives one.</summary>
    private async Task<(HttpClient Client, Guid PlayerId)> PlayerAsync(string name, PlayerGender? gender = null)
    {
        var client = await factory.CreateSignedInClientAsync();
        var response = await client.PostAsJsonAsync("/players", new { name, gender = gender?.ToString() });
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (client, (await response.Content.ReadFromJsonAsync<CreatePlayerResponse>())!.Id);
    }

    private async Task<Guid> JoinedAsync(HttpClient manager, Guid clubId, string name, PlayerGender gender)
    {
        var (client, playerId) = await PlayerAsync(name, gender);
        using (client)
        {
            (await factory.AskToJoinAsync(client, clubId, playerId)).EnsureSuccessStatusCode();
        }
        (await manager.PutAsync($"/clubs/{clubId}/members/{playerId}/approval", null)).EnsureSuccessStatusCode();
        return playerId;
    }

    private static async Task<GetClubMembersResponse> MembersAsync(HttpClient manager, Guid clubId, string query = "") =>
        (await manager.GetFromJsonAsync<GetClubMembersResponse>($"/clubs/{clubId}/members?{query}"))!;

    private static async Task<IEnumerable<string>> NamesAsync(HttpClient manager, Guid clubId, string query = "") =>
        (await MembersAsync(manager, clubId, query)).Members.Select(m => m.Name);

    [Fact]
    public async Task Members_come_by_name_a_family_together_one_page_at_a_time()
    {
        var (clubId, manager) = await ClubAsync();
        var family = AnEmail("family");
        await AddAsync(manager, clubId, "Zoe", family);
        await AddAsync(manager, clubId, "Bea");
        await AddAsync(manager, clubId, "Abe", family);
        await AddAsync(manager, clubId, "Cal");

        // Zoe comes with Abe, whose login holds them both.
        Assert.Equal(["Abe", "Zoe", "Bea", "Cal"], await NamesAsync(manager, clubId));

        var first = await MembersAsync(manager, clubId, "limit=3");
        var second = await MembersAsync(manager, clubId, "limit=3&offset=3");
        Assert.Equal(["Abe", "Zoe", "Bea"], first.Members.Select(m => m.Name));
        Assert.Equal((4, 0, 3), (first.Page.Total, first.Page.Offset, first.Page.Limit));
        Assert.Equal(["Cal"], second.Members.Select(m => m.Name));
        Assert.Equal((4, 3, 3), (second.Page.Total, second.Page.Offset, second.Page.Limit));
        Assert.Empty(await NamesAsync(manager, clubId, "offset=4"));
    }

    [Fact]
    public async Task A_search_finds_part_of_a_name_in_any_case_and_never_an_email()
    {
        var (clubId, manager) = await ClubAsync();
        await AddAsync(manager, clubId, "Samira Khan", AnEmail("jordan"));
        await AddAsync(manager, clubId, "Jo 50% Off");
        await AddAsync(manager, clubId, "Jordan Lee");

        Assert.Equal(["Samira Khan"], await NamesAsync(manager, clubId, "q=%20sAMi%20"));
        // Not Samira, whose email has it.
        var jordan = await MembersAsync(manager, clubId, "q=jordan");
        Assert.Equal(["Jordan Lee"], jordan.Members.Select(m => m.Name));
        Assert.Equal(1, jordan.Page.Total);
        // Its % and _ are themselves, not wildcards.
        Assert.Equal(["Jo 50% Off"], await NamesAsync(manager, clubId, "q=%25"));
        Assert.Empty(await NamesAsync(manager, clubId, "q=_"));
        // Nothing to search for: everyone.
        Assert.Equal(3, (await NamesAsync(manager, clubId, "q=%20")).Count());
    }

    [Fact]
    public async Task Members_are_filtered_by_this_Clubs_Level_and_by_Gender()
    {
        var (clubId, manager) = await ClubAsync();
        var (elsewhere, elsewhereManager) = await ClubAsync();
        using var _ = elsewhereManager;
        var ann = await JoinedAsync(manager, clubId, "Ann", PlayerGender.Female);
        var bob = await JoinedAsync(manager, clubId, "Bob", PlayerGender.Male);
        await JoinedAsync(manager, clubId, "Cat", PlayerGender.Female);
        async Task LevelAsync(Guid playerId, int level) =>
            (await manager.PutAsJsonAsync($"/clubs/{clubId}/members/{playerId}/level", new { level })).EnsureSuccessStatusCode();
        await LevelAsync(ann, 3);
        await LevelAsync(bob, 3);

        Assert.Equal(["Ann", "Bob"], await NamesAsync(manager, clubId, "level=3"));
        Assert.Equal(["Ann", "Cat"], await NamesAsync(manager, clubId, "gender=Female"));
        Assert.Equal(["Ann"], await NamesAsync(manager, clubId, "level=3&gender=Female"));
        Assert.Equal(["Bob"], await NamesAsync(manager, clubId, "level=3&q=b"));
        Assert.Equal(0, (await MembersAsync(manager, clubId, "level=5")).Page.Total);
        // Another Club's members, Levels included, are its own.
        Assert.Empty(await NamesAsync(elsewhereManager, elsewhere));
    }

    [Theory]
    [InlineData("offset=-1", "offset")]
    [InlineData("limit=0", "limit")]
    [InlineData("limit=101", "limit")]
    [InlineData("level=0", "level")]
    [InlineData("level=6", "level")]
    [InlineData("gender=3", "gender")]
    [InlineData("q=%00", "q")]
    public async Task Paging_search_or_filters_out_of_range_are_refused(string query, string field)
    {
        var (clubId, manager) = await ClubAsync();
        using var _ = manager;

        var response = await manager.GetAsync($"/clubs/{clubId}/members?{query}");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.True((await response.Content.ReadFromJsonAsync<ValidationProblemDetails>())!.Errors.ContainsKey(field));
    }

    [Fact]
    public async Task A_Gender_that_is_not_one_of_the_two_is_refused()
    {
        var (clubId, manager) = await ClubAsync();
        using var _ = manager;

        Assert.Equal(HttpStatusCode.BadRequest, (await manager.GetAsync($"/clubs/{clubId}/members?gender=Sometimes")).StatusCode);
    }

    [Fact]
    public async Task The_Club_counts_its_members_and_pre_approved_emails_and_lists_who_is_asking_oldest_first()
    {
        var (clubId, manager) = await ClubAsync();
        var name = (await manager.GetFromJsonAsync<GetClubsResponse>("/clubs"))!.Clubs.Single(c => c.Id == clubId).Name;
        await AddAsync(manager, clubId, "In Already");
        var (late, zed) = await PlayerAsync("Zed");
        var (later, amy) = await PlayerAsync("Amy");
        using var _ = late;
        using var __ = later;
        (await factory.AskToJoinAsync(late, clubId, zed)).EnsureSuccessStatusCode();
        (await factory.AskToJoinAsync(later, clubId, amy)).EnsureSuccessStatusCode();
        var expected = new[] { AnEmail("a"), AnEmail("b") };
        foreach (var email in expected.Reverse())
        {
            (await manager.PostAsJsonAsync($"/clubs/{clubId}/invites", new { email })).EnsureSuccessStatusCode();
        }

        var club = await manager.GetClubAsync(clubId);

        Assert.Equal((clubId, name, 1, 2), (club.Id, club.Name, club.MemberCount, club.InviteCount));
        Assert.Equal([zed, amy], club.PendingMembers.Select(p => p.PlayerId));
        var email0 = (await late.GetFromJsonAsync<GetCurrentUserResponse>("/auth/me"))!.Email;
        Assert.Equal(("Zed", email0), (club.PendingMembers[0].Name, club.PendingMembers[0].Email));
        // Someone asking isn't a member, and the pre-approved emails are by address.
        Assert.Equal(["In Already"], await NamesAsync(manager, clubId));
        Assert.Equal(expected, (await manager.GetClubInvitesAsync(clubId)).Select(i => i.Email));
    }

    [Fact]
    public async Task A_member_carries_the_roles_of_whoever_holds_them()
    {
        var (clubId, manager) = await ClubAsync();
        var email = AnEmail("parent");
        await AddAsync(manager, clubId, "Child", email);
        await AddAsync(manager, clubId, "Parent", email);
        await AddAsync(manager, clubId, "Someone Else");
        var userId = (await MembersAsync(manager, clubId, "q=Parent")).Members.Single().UserId;
        (await manager.PutAsync($"/clubs/{clubId}/social-managers/{userId}", null)).EnsureSuccessStatusCode();
        (await manager.PutAsync($"/clubs/{clubId}/league-managers/{userId}", null)).EnsureSuccessStatusCode();

        var members = (await MembersAsync(manager, clubId)).Members;

        ClubRoleKind[] both = [ClubRoleKind.LeagueManager, ClubRoleKind.SocialManager];
        Assert.Equal(both, members.Single(m => m.Name == "Child").Roles);
        Assert.Equal(both, members.Single(m => m.Name == "Parent").Roles);
        Assert.Empty(members.Single(m => m.Name == "Someone Else").Roles);
        // The Club lists them too, after its manager.
        Assert.Equal(
            [ClubRoleKind.Manager, .. both],
            (await manager.GetClubAsync(clubId)).Roles.Select(r => r.Role));
    }

    [Theory]
    [InlineData("")]
    [InlineData("/members")]
    [InlineData("/invites")]
    public async Task A_Club_that_does_not_exist_is_not_found(string path)
    {
        var admin = await factory.AdminClientAsync();

        Assert.Equal(HttpStatusCode.NotFound, (await admin.GetAsync($"/clubs/{Guid.NewGuid()}{path}")).StatusCode);
    }
}
