using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Clubs.Contracts;
using SocialTennis.Api.Features.Players.Contracts;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// A Player's Gender, Level and Rating, and Players a
/// Manager adds for people who haven't signed in yet. Each Club gives its own
/// Level and Rating, on the membership.
/// </summary>
public class PlayerDetailsTests(AuthTestFactory factory) : IClassFixture<AuthTestFactory>
{
    private static async Task<IReadOnlyList<PlayerSummary>> PlayersAsync(HttpClient client) =>
        (await client.GetFromJsonAsync<GetPlayersResponse>("/players"))!.Players;

    private static async Task<Guid> CreatePlayerAsync(HttpClient client, object body)
    {
        var response = await client.PostAsJsonAsync("/players", body);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<CreatePlayerResponse>())!.Id;
    }

    private static async Task<ClubMember> MemberAsync(HttpClient manager, Guid clubId, Guid playerId) =>
        (await manager.GetClubMembersAsync(clubId)).Single(member => member.PlayerId == playerId);

    private static async Task ApproveAsync(HttpClient manager, Guid clubId, Guid playerId) =>
        (await manager.PutAsync($"/clubs/{clubId}/members/{playerId}/approval", null)).EnsureSuccessStatusCode();

    /// <summary>A Player asking to join the factory's Club, so its managers can see them.</summary>
    private async Task<(HttpClient Client, Guid PlayerId, Guid ClubId)> PlayerAskingToJoinAsync(object? player = null)
    {
        var client = await factory.CreateSignedInClientAsync();
        var playerId = await CreatePlayerAsync(client, player ?? new { name = "Sam" });
        var clubId = await factory.AClubIdAsync();
        (await factory.AskToJoinAsync(client, clubId, playerId)).EnsureSuccessStatusCode();
        return (client, playerId, clubId);
    }

    /// <summary>A Player the Club's manager has let in.</summary>
    private async Task<(HttpClient Client, Guid PlayerId, Guid ClubId)> MemberOfAClubAsync(HttpClient manager, object? player = null)
    {
        var asking = await PlayerAskingToJoinAsync(player);
        await ApproveAsync(manager, asking.ClubId, asking.PlayerId);
        return asking;
    }

    private static Task<HttpResponseMessage> RateAsync(HttpClient client, Guid clubId, Guid playerId, int rating) =>
        client.PutAsJsonAsync($"/clubs/{clubId}/members/{playerId}/rating", new { rating });

    private static string LevelPath(Guid clubId, Guid playerId) => $"/clubs/{clubId}/members/{playerId}/level";

    /// <summary>A Club of its own, made by the Admin, and a manager of it.</summary>
    private async Task<(Guid ClubId, HttpClient Manager)> AnotherClubAsync()
    {
        var admin = await factory.AdminClientAsync();
        var clubId = (await (await admin.PostAsJsonAsync("/clubs", new { name = $"Elsewhere {Guid.NewGuid():N}" }))
            .Content.ReadFromJsonAsync<CreateClubResponse>())!.Id;
        return (clubId, await factory.CreateManagerClientAsync(clubId));
    }

    [Fact]
    public async Task A_Player_is_created_with_a_Gender_or_with_just_a_name_and_never_with_a_Level()
    {
        using var client = await factory.CreateSignedInClientAsync();

        // A Level is a Club manager's to give: one sent here is ignored, like any field the request doesn't have.
        var sam = await CreatePlayerAsync(client, new { name = "Sam", gender = "Female", level = 3 });
        await CreatePlayerAsync(client, new { name = "Alex" });
        (await factory.AskToJoinAsync(client, await factory.AClubIdAsync(), sam)).EnsureSuccessStatusCode();

        var players = await PlayersAsync(client);
        Assert.Equal([PlayerGender.Female, null], players.Select(player => player.Gender));
        Assert.Null(Assert.Single(players[0].Clubs).Level);
    }

    [Fact]
    public async Task The_holding_User_edits_Name_and_Gender_as_a_whole_and_never_the_Level()
    {
        using var manager = await factory.CreateManagerClientAsync();
        var (client, playerId, clubId) = await MemberOfAClubAsync(manager, new { name = "Sam", gender = "Male" });
        using var _ = client;
        (await manager.PutAsJsonAsync(LevelPath(clubId, playerId), new { level = 2 })).EnsureSuccessStatusCode();

        var edit = await client.PutAsJsonAsync($"/players/{playerId}", new { name = "Sam Smith", gender = "Female", level = 5 });
        Assert.Equal(HttpStatusCode.NoContent, edit.StatusCode);
        var edited = Assert.Single(await PlayersAsync(client));
        Assert.Equal(("Sam Smith", PlayerGender.Female, 2), (edited.Name, edited.Gender, Assert.Single(edited.Clubs).Level));

        // A field left out is cleared, and the Level isn't one of the holder's.
        await client.PutAsJsonAsync($"/players/{playerId}", new { name = "Sam Smith" });
        var cleared = Assert.Single(await PlayersAsync(client));
        Assert.Equal((null, 2), (cleared.Gender, Assert.Single(cleared.Clubs).Level));
    }

    [Fact]
    public async Task A_Club_manager_gives_someone_asking_to_join_a_Level_and_takes_it_away()
    {
        using var manager = await factory.CreateManagerClientAsync();
        var (client, playerId, clubId) = await PlayerAskingToJoinAsync();
        using var _ = client;

        // Still asking: the manager sees them, and may give them a Level before approving them.
        var set = await manager.PutAsJsonAsync(LevelPath(clubId, playerId), new { level = 4 });

        Assert.Equal(HttpStatusCode.NoContent, set.StatusCode);
        Assert.Contains((await manager.GetClubAsync(clubId)).PendingMembers, pending => pending.PlayerId == playerId);
        // The holder sees it on their Player's Club.
        Assert.Equal(4, Assert.Single(Assert.Single(await PlayersAsync(client)).Clubs).Level);

        // Approving keeps it, and none takes it away.
        await ApproveAsync(manager, clubId, playerId);
        Assert.Equal(4, (await MemberAsync(manager, clubId, playerId)).Level);
        (await manager.PutAsJsonAsync(LevelPath(clubId, playerId), new { level = (int?)null })).EnsureSuccessStatusCode();
        Assert.Null((await MemberAsync(manager, clubId, playerId)).Level);
    }

    [Fact]
    public async Task Each_Club_gives_its_own_Level_and_leaves_the_others_alone()
    {
        using var manager = await factory.CreateManagerClientAsync();
        var (client, playerId, clubId) = await MemberOfAClubAsync(manager);
        using var _ = client;
        var (elsewhere, elsewhereManager) = await AnotherClubAsync();
        using var __ = elsewhereManager;
        (await factory.AskToJoinAsync(client, elsewhere, playerId)).EnsureSuccessStatusCode();
        await ApproveAsync(elsewhereManager, elsewhere, playerId);

        (await manager.PutAsJsonAsync(LevelPath(clubId, playerId), new { level = 4 })).EnsureSuccessStatusCode();
        (await elsewhereManager.PutAsJsonAsync(LevelPath(elsewhere, playerId), new { level = 2 })).EnsureSuccessStatusCode();
        Assert.Equal(2, (await MemberAsync(elsewhereManager, elsewhere, playerId)).Level);
        // An Admin gives any Club's.
        var admin = await factory.AdminClientAsync();
        (await admin.PutAsJsonAsync(LevelPath(elsewhere, playerId), new { level = 1 })).EnsureSuccessStatusCode();

        Assert.Equal(4, (await MemberAsync(manager, clubId, playerId)).Level);
        Assert.Equal(1, (await MemberAsync(elsewhereManager, elsewhere, playerId)).Level);
        var clubs = Assert.Single(await PlayersAsync(client)).Clubs;
        Assert.Equal(4, clubs.Single(club => club.Id == clubId).Level);
        Assert.Equal(1, clubs.Single(club => club.Id == elsewhere).Level);
    }

    [Fact]
    public async Task A_Level_and_a_Rating_go_with_the_membership()
    {
        using var manager = await factory.CreateManagerClientAsync();
        var (client, playerId, clubId) = await MemberOfAClubAsync(manager);
        using var _ = client;
        (await manager.PutAsJsonAsync(LevelPath(clubId, playerId), new { level = 3 })).EnsureSuccessStatusCode();
        (await RateAsync(manager, clubId, playerId, 7)).EnsureSuccessStatusCode();

        // They leave, and come back: the Club gives them a Level afresh, and they start at Rating 1, as anyone new does.
        (await client.DeleteAsync($"/players/{playerId}/clubs/{clubId}")).EnsureSuccessStatusCode();
        (await factory.AskToJoinAsync(client, clubId, playerId)).EnsureSuccessStatusCode();
        await ApproveAsync(manager, clubId, playerId);

        var back = await MemberAsync(manager, clubId, playerId);
        Assert.Equal((null, 1), (back.Level, back.Rating));
    }

    [Theory]
    [InlineData(0)]
    [InlineData(6)]
    public async Task A_Level_outside_1_to_5_is_refused(int level)
    {
        using var manager = await factory.CreateManagerClientAsync();
        var (client, playerId, clubId) = await MemberOfAClubAsync(manager);
        using var _ = client;

        var response = await manager.PutAsJsonAsync(LevelPath(clubId, playerId), new { level });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Null((await MemberAsync(manager, clubId, playerId)).Level);
    }

    [Theory]
    [InlineData("level")]
    [InlineData("rating")]
    public async Task Only_a_manager_of_the_Club_gives_a_Level_or_a_Rating_there_and_only_to_someone_in_it(string what)
    {
        using var manager = await factory.CreateManagerClientAsync();
        var (client, playerId, clubId) = await MemberOfAClubAsync(manager);
        using var _ = client;
        // Someone else's: a Player the holder added now would be in the Club at once.
        using var lonerClient = await factory.CreateSignedInClientAsync();
        var loner = await CreatePlayerAsync(lonerClient, new { name = "In no club" });
        var (elsewhere, otherClubsManager) = await AnotherClubAsync();
        using var __ = otherClubsManager;
        string Route(Guid club, Guid player) => $"/clubs/{club}/members/{player}/{what}";
        var body = new Dictionary<string, int> { [what] = 3 };

        // The holder is a member, so sees the Club, and is refused; a manager of another Club can't see it at all.
        Assert.Equal(HttpStatusCode.Forbidden, (await client.PutAsJsonAsync(Route(clubId, playerId), body)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await otherClubsManager.PutAsJsonAsync(Route(clubId, playerId), body)).StatusCode);
        // In their own Club, for a Player who isn't in it, or none: there's nothing to give.
        Assert.Equal(HttpStatusCode.NotFound, (await otherClubsManager.PutAsJsonAsync(Route(elsewhere, playerId), body)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await manager.PutAsJsonAsync(Route(clubId, loner), body)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await manager.PutAsJsonAsync(Route(clubId, Guid.NewGuid()), body)).StatusCode);
        var member = await MemberAsync(manager, clubId, playerId);
        Assert.Equal((null, 1), (member.Level, member.Rating));
    }

    [Fact]
    public async Task A_Gender_that_is_not_one_of_the_two_is_refused()
    {
        using var client = await factory.CreateSignedInClientAsync();

        var response = await client.PostAsJsonAsync("/players", new { name = "Sam", gender = "Sometimes" });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Empty(await PlayersAsync(client));
    }

    [Fact]
    public async Task A_Players_Rating_is_1_whatever_Level_it_is_given()
    {
        using var manager = await factory.CreateManagerClientAsync();
        var (client, playerId, clubId) = await MemberOfAClubAsync(manager);
        using var _ = client;

        (await manager.PutAsJsonAsync(LevelPath(clubId, playerId), new { level = 5 })).EnsureSuccessStatusCode();

        Assert.Equal(1, (await MemberAsync(manager, clubId, playerId)).Rating);
    }

    [Fact]
    public async Task A_Club_manager_sets_a_Rating_and_nothing_the_holder_does_changes_it()
    {
        using var manager = await factory.CreateManagerClientAsync();
        var (client, playerId, clubId) = await MemberOfAClubAsync(manager);
        using var _ = client;

        var set = await RateAsync(manager, clubId, playerId, 42);

        Assert.Equal(HttpStatusCode.NoContent, set.StatusCode);
        Assert.Equal(42, (await MemberAsync(manager, clubId, playerId)).Rating);

        // The holder: not through the Rating route, and not by slipping it into an edit.
        Assert.Equal(HttpStatusCode.Forbidden, (await RateAsync(client, clubId, playerId, 99)).StatusCode);
        await client.PutAsJsonAsync($"/players/{playerId}", new { name = "Sam", level = 4, rating = 99 });
        var member = await MemberAsync(manager, clubId, playerId);
        Assert.Equal(42, member.Rating);
        Assert.Null(member.Level);
    }

    [Fact]
    public async Task Each_Club_rates_its_own_members_and_leaves_the_others_alone()
    {
        using var manager = await factory.CreateManagerClientAsync();
        var (client, playerId, clubId) = await MemberOfAClubAsync(manager);
        using var _ = client;
        var (elsewhere, elsewhereManager) = await AnotherClubAsync();
        using var __ = elsewhereManager;
        (await factory.AskToJoinAsync(client, elsewhere, playerId)).EnsureSuccessStatusCode();

        // Still asking there: rated once they're let in (ADR-0007), so there's no member to rate yet.
        Assert.Equal(HttpStatusCode.NotFound, (await RateAsync(elsewhereManager, elsewhere, playerId, 9)).StatusCode);

        await ApproveAsync(elsewhereManager, elsewhere, playerId);
        (await RateAsync(manager, clubId, playerId, 40)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.NoContent, (await RateAsync(elsewhereManager, elsewhere, playerId, 9)).StatusCode);
        Assert.Equal(9, (await MemberAsync(elsewhereManager, elsewhere, playerId)).Rating);
        // An Admin rates in any Club.
        var admin = await factory.AdminClientAsync();
        (await RateAsync(admin, elsewhere, playerId, 12)).EnsureSuccessStatusCode();

        Assert.Equal(40, (await MemberAsync(manager, clubId, playerId)).Rating);
        Assert.Equal(12, (await MemberAsync(elsewhereManager, elsewhere, playerId)).Rating);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-3)]
    [InlineData(10_001)]
    public async Task A_Rating_outside_its_range_is_refused(int rating)
    {
        using var manager = await factory.CreateManagerClientAsync();
        var (client, playerId, clubId) = await MemberOfAClubAsync(manager);
        using var _ = client;

        var response = await RateAsync(manager, clubId, playerId, rating);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(1, (await MemberAsync(manager, clubId, playerId)).Rating);
    }

    [Fact]
    public async Task A_Manager_adds_Players_for_an_email_and_whoever_signs_in_with_it_holds_them_all()
    {
        using var manager = await factory.CreateManagerClientAsync();
        var clubId = await factory.AClubIdAsync();
        var typed = $"Parent-{Guid.NewGuid():N}@Example.test";
        var email = typed.ToLowerInvariant();

        var first = await manager.PostAsJsonAsync($"/clubs/{clubId}/players", new { name = "  Alex Junior ", email = typed });
        var second = await manager.PostAsJsonAsync($"/clubs/{clubId}/players", new { name = "Sam Junior", email });

        Assert.Equal(HttpStatusCode.Created, first.StatusCode);
        Assert.Equal(HttpStatusCode.Created, second.StatusCode);
        var added = (await first.Content.ReadFromJsonAsync<AddClubPlayerResponse>())!;
        Assert.Equal("Alex Junior", added.Name);
        var before = await MemberAsync(manager, clubId, added.PlayerId);
        Assert.Equal((email, false, 1), (before.Email, before.SignedIn, before.Rating));

        // Nobody has signed in with that address until now.
        using var parent = await factory.CreateSignedInClientAsync(email);

        var held = await PlayersAsync(parent);
        Assert.Equal(["Alex Junior", "Sam Junior"], held.Select(player => player.Name));
        Assert.All(held, player => Assert.True(Assert.Single(player.Clubs).Approved));
        Assert.True((await MemberAsync(manager, clubId, added.PlayerId)).SignedIn);

        // And from then on they are theirs to edit, like any other.
        var edit = await parent.PutAsJsonAsync($"/players/{added.PlayerId}", new { name = "Alex J", level = 2 });
        Assert.Equal(HttpStatusCode.NoContent, edit.StatusCode);
    }

    // The nightly purge deletes ended sessions: a member who signed in once mustn't read "Not signed in yet" again.
    [Fact]
    public async Task A_member_who_signed_out_has_still_signed_in_after_the_nightly_purge()
    {
        using var manager = await factory.CreateManagerClientAsync();
        var clubId = await factory.AClubIdAsync();
        var email = $"signed-out-{Guid.NewGuid():N}@example.test";
        var response = await manager.PostAsJsonAsync($"/clubs/{clubId}/players", new { name = "Out Again", email });
        var added = (await response.Content.ReadFromJsonAsync<AddClubPlayerResponse>())!;

        using var member = await factory.CreateSignedInClientAsync(email);
        (await member.DeleteAsync("/auth/sessions/current")).EnsureSuccessStatusCode();
        // What the nightly purge does, for this member only: the job itself clears the whole database,
        // which JobsTests is counting rows in at the same time.
        await using (var scope = factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<TennisDbContext>();
            Assert.Equal(1, await db.SessionTokens
                .Where(t => t.User.Email == email && t.RevokedAt != null)
                .ExecuteDeleteAsync());
        }

        Assert.True((await MemberAsync(manager, clubId, added.PlayerId)).SignedIn);
    }

    // Signed in before LastSignedInAt was recorded: the session says so.
    [Fact]
    public async Task A_member_signed_in_since_before_it_was_recorded_has_signed_in()
    {
        using var manager = await factory.CreateManagerClientAsync();
        var clubId = await factory.AClubIdAsync();
        var email = $"earlier-{Guid.NewGuid():N}@example.test";
        var response = await manager.PostAsJsonAsync($"/clubs/{clubId}/players", new { name = "Here Before", email });
        var added = (await response.Content.ReadFromJsonAsync<AddClubPlayerResponse>())!;

        using var member = await factory.CreateSignedInClientAsync(email);
        await using (var scope = factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<TennisDbContext>();
            await db.Users
                .Where(u => u.Email == email)
                .ExecuteUpdateAsync(set => set.SetProperty(u => u.LastSignedInAt, (DateTimeOffset?)null));
        }

        Assert.True((await MemberAsync(manager, clubId, added.PlayerId)).SignedIn);
    }

    [Fact]
    public async Task A_Player_added_for_someone_already_signed_in_is_theirs_at_once_and_lets_their_own_Players_in()
    {
        using var manager = await factory.CreateManagerClientAsync();
        var clubId = await factory.AClubIdAsync();
        var email = $"here-{Guid.NewGuid():N}@example.test";
        using var client = await factory.CreateSignedInClientAsync(email);
        var own = await CreatePlayerAsync(client, new { name = "Pat" });

        await manager.PostAsJsonAsync($"/clubs/{clubId}/players", new { name = "Pat Junior", email });

        // The login is let in, as pre-approving its email would: Pat joins with Pat Junior.
        var players = await PlayersAsync(client);
        Assert.Equal(["Pat", "Pat Junior"], players.Select(player => player.Name));
        Assert.All(players, player => Assert.True(Assert.Single(player.Clubs, club => club.Id == clubId).Approved, player.Name));
        Assert.Contains(players, player => player.Id == own);
    }

    [Fact]
    public async Task Someone_else_signing_in_does_not_get_a_Player_added_for_another_email()
    {
        using var manager = await factory.CreateManagerClientAsync();
        var clubId = await factory.AClubIdAsync();
        await manager.PostAsJsonAsync(
            $"/clubs/{clubId}/players", new { name = "Not Yours", email = $"other-{Guid.NewGuid():N}@example.test" });

        using var stranger = await factory.CreateSignedInClientAsync();

        Assert.Empty(await PlayersAsync(stranger));
    }

    [Theory]
    [InlineData("", "someone@example.test")]
    [InlineData("Sam", "")]
    [InlineData("Sam", "not-an-email")]
    public async Task Adding_a_Player_needs_a_name_and_an_email(string name, string email)
    {
        using var manager = await factory.CreateManagerClientAsync();
        var clubId = await factory.AClubIdAsync();

        var response = await manager.PostAsJsonAsync($"/clubs/{clubId}/players", new { name, email });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Only_a_Manager_adds_Players_and_only_to_a_Club_that_exists()
    {
        using var outsider = await factory.CreateSignedInClientAsync();
        using var manager = await factory.CreateManagerClientAsync();
        var (player, playerId, clubId) = await MemberOfAClubAsync(manager);
        using var _ = player;
        var body = new { name = "Sam", email = "someone@example.test" };

        Assert.Equal(HttpStatusCode.Forbidden, (await player.PostAsJsonAsync($"/clubs/{clubId}/players", body)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await outsider.PostAsJsonAsync($"/clubs/{clubId}/players", body)).StatusCode);
        Assert.Equal(
            HttpStatusCode.NotFound,
            (await manager.PostAsJsonAsync($"/clubs/{Guid.NewGuid()}/players", body)).StatusCode);
    }

    [Fact]
    public async Task A_Player_can_belong_to_more_than_one_Club_at_once()
    {
        var admin = await factory.AdminClientAsync();
        using var client = await factory.CreateSignedInClientAsync();
        var playerId = await CreatePlayerAsync(client, new { name = "Sam" });
        var firstClub = await factory.AClubIdAsync();
        var secondClub = (await (await admin.PostAsJsonAsync("/clubs", new { name = $"Second {Guid.NewGuid():N}" }))
            .Content.ReadFromJsonAsync<CreateClubResponse>())!.Id;

        await factory.AskToJoinAsync(client, firstClub, playerId);
        await factory.AskToJoinAsync(client, secondClub, playerId);
        await admin.PutAsync($"/clubs/{firstClub}/members/{playerId}/approval", null);
        await admin.PutAsync($"/clubs/{secondClub}/members/{playerId}/approval", null);

        var clubs = Assert.Single(await PlayersAsync(client)).Clubs;
        Assert.Equal(new[] { firstClub, secondClub }.Order(), clubs.Select(club => club.Id).Order());
        Assert.All(clubs, club => Assert.True(club.Approved));
    }
}
