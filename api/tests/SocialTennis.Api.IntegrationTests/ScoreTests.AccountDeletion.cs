using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Auth.Contracts;
using SocialTennis.Api.Features.Clubs.Contracts;
using SocialTennis.Api.Features.Leagues.Contracts;
using SocialTennis.Api.Features.Players.Contracts;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// An Admin deletes a User (ADR-0024): their Players become Former
/// players, results intact, and the User leaves no trace. Here because it
/// needs a League with results, which these tests build.
/// </summary>
public partial class ScoreTests
{
    private static async Task<Guid> UserIdAsync(HttpClient client) =>
        (await MeAsync(client)).UserId;

    private async Task<HttpResponseMessage> DeleteUserAsync(Guid userId) =>
        await (await factory.AdminClientAsync()).DeleteAsync($"/users/{userId}");

    [Fact]
    public async Task Deleting_a_User_makes_their_Players_Former_players_and_keeps_every_result()
    {
        var game = await SinglesAsync(OneSetOf6);
        (await SubmitAsync(game.Una.Client, game.GameId, game.Una.PlayerId, [Set(6, 2)])).EnsureSuccessStatusCode();
        var before = await LadderOfAsync(game.Vic.Client, game.LeagueId);

        var una = await UserIdAsync(game.Una.Client);
        Assert.Equal(HttpStatusCode.NoContent, (await DeleteUserAsync(una)).StatusCode);
        // Deleting her again changes nothing.
        Assert.Equal(HttpStatusCode.NoContent, (await DeleteUserAsync(una)).StatusCode);

        // Una's session went with her.
        Assert.Equal(HttpStatusCode.Unauthorized, (await game.Una.Client.GetAsync("/players")).StatusCode);
        // The Game, its Score and its history read "Former player"; the Standings are as they were.
        var seen = await GameAsync(game.Vic.Client, game.GameId);
        Assert.Equal(Player.FormerPlayerName, seen.Sides.Single(s => s.Side == 1).Players.Single().Name);
        Assert.Equal((1, Player.FormerPlayerName), (seen.Score!.Winner, seen.Score.SubmittedBy));
        Assert.Equal(Player.FormerPlayerName, Assert.Single(seen.History).By);
        var after = await LadderOfAsync(game.Vic.Client, game.LeagueId);
        Assert.Equal(
            before.Divisions[0].Standings.Select(s => (s.TeamId, s.Rank, s.Won, s.Lost)),
            after.Divisions[0].Standings.Select(s => (s.TeamId, s.Rank, s.Won, s.Lost)));
        // Still in the League, with no email, and no longer a member of the Club.
        var league = (await game.Manager.GetFromJsonAsync<GetLeagueResponse>($"/leagues/{game.LeagueId}"))!;
        var former = league.Participants.Single(p => p.PlayerId == game.Una.PlayerId);
        Assert.Equal((Player.FormerPlayerName, (string?)null, (PlayerGender?)null), (former.Name, former.Email, former.Gender));
        Assert.DoesNotContain(await game.Manager.GetClubMembersAsync(game.ClubId), m => m.PlayerId == game.Una.PlayerId);
    }

    [Fact]
    public async Task A_deleted_Managers_override_reads_as_a_manager_and_names_no_Former_player()
    {
        var game = await SinglesAsync(OneSetOf6);
        (await SubmitAsync(game.Una.Client, game.GameId, game.Una.PlayerId, [Set(6, 2)])).EnsureSuccessStatusCode();
        // A Manager with a Player of their own, so the override is named by it.
        using var manager = await factory.CreateManagerClientAsync(game.ClubId);
        (await manager.PostAsJsonAsync("/players", new { name = "Morgan Manager" })).EnsureSuccessStatusCode();
        var version = (await GameAsync(manager, game.GameId)).Score!.Version;
        (await OverrideAsync(manager, game.GameId, version, [Set(2, 6)])).EnsureSuccessStatusCode();
        Assert.Equal("Morgan Manager", (await GameAsync(game.Vic.Client, game.GameId)).History[0].By);

        (await DeleteUserAsync(await UserIdAsync(manager))).EnsureSuccessStatusCode();

        // The Manager's Player is a Former player now, but the override isn't theirs as a Player:
        // it names nobody, which the page shows as "A manager".
        var seen = await GameAsync(game.Vic.Client, game.GameId);
        Assert.Null(seen.History[0].By);
        Assert.Equal("Una", seen.History[1].By);
    }

    [Fact]
    public async Task A_deleted_Manager_who_marked_a_Game_not_played_is_deleted_and_the_mark_stays()
    {
        // The mark points at its Manager under a Restrict key: left in place, it would block the delete.
        var game = await SinglesAsync(OneSetOf6);
        using var manager = await factory.CreateManagerClientAsync(game.ClubId);
        (await VoidAsync(manager, game.GameId)).EnsureSuccessStatusCode();

        Assert.Equal(HttpStatusCode.NoContent, (await DeleteUserAsync(await UserIdAsync(manager))).StatusCode);

        Assert.True((await GameAsync(game.Vic.Client, game.GameId)).NotPlayed);
    }

    [Fact]
    public async Task A_deleted_email_signs_up_again_empty_and_its_old_links_and_invites_are_gone()
    {
        var email = $"forgotten-{Guid.NewGuid():N}@example.test";
        using var client = await factory.CreateSignedInClientAsync(email);
        (await client.PostAsJsonAsync("/players", new { name = "Fran" })).EnsureSuccessStatusCode();
        var oldUser = await UserIdAsync(client);
        // A sign-in link not yet used, and an invite waiting for the email at a second Club.
        using var anonymous = factory.CreateClient();
        (await anonymous.PostAsJsonAsync("/auth/magic-link", new { email })).EnsureSuccessStatusCode();
        var unused = factory.Sender.TokenFor(email);
        var (otherClub, manager) = await ClubAsync();
        (await manager.PostAsJsonAsync($"/clubs/{otherClub}/invites", new { email })).EnsureSuccessStatusCode();

        (await DeleteUserAsync(oldUser)).EnsureSuccessStatusCode();

        Assert.Equal(HttpStatusCode.Unauthorized, (await anonymous.PostAsJsonAsync("/auth/sessions", new { token = unused })).StatusCode);
        Assert.DoesNotContain(await manager.GetClubInvitesAsync(otherClub), i => i.Email == email);
        using var again = await factory.CreateSignedInClientAsync(email);
        Assert.NotEqual(oldUser, await UserIdAsync(again));
        Assert.Empty(await PlayersAsync(again));
    }

    [Fact]
    public async Task A_waiting_request_naming_a_deleted_Player_as_partner_is_withdrawn()
    {
        var (clubId, manager) = await ClubAsync();
        var leagueId = await NewLeagueAsync(manager, clubId, OneSetOf6, "DoublesMix");
        var ann = await MemberAsync(manager, clubId, "Ann");
        var bob = await MemberAsync(manager, clubId, "Bob");
        (await ann.Client.PostAsJsonAsync($"/leagues/{leagueId}/join-requests", new { playerId = ann.PlayerId, partnerId = bob.PlayerId }))
            .EnsureSuccessStatusCode();

        (await DeleteUserAsync(await UserIdAsync(bob.Client))).EnsureSuccessStatusCode();

        var league = (await manager.GetFromJsonAsync<GetLeagueResponse>($"/leagues/{leagueId}"))!;
        Assert.DoesNotContain(league.JoinRequests, r => r.PlayerId == ann.PlayerId);
    }

    /// <summary>
    /// Deleting a User, as asking sees it: the email's admission lock held while
    /// their Player becomes a Former player and leaves the Club. A request made
    /// meanwhile waits for the lock, then finds the Player held by nobody.
    /// </summary>
    private async Task<HttpResponseMessage> AskWhileDeletingAsync(string email, Guid playerId, Func<Task<HttpResponseMessage>> ask)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<TennisDbContext>();
        await using var deleting = await db.Database.BeginTransactionAsync();
        await AdvisoryLocks.TakeAsync(db, AdvisoryLock.Admission, email, CancellationToken.None);
        var asking = ask();
        await factory.WaitingOnAsync(await BackendAsync(db));
        await db.Players
            .Where(p => p.Id == playerId)
            .ExecuteUpdateAsync(set => set.SetProperty(p => p.UserId, (Guid?)null).SetProperty(p => p.Name, Player.FormerPlayerName));
        await db.ClubMemberships.Where(m => m.PlayerId == playerId).ExecuteDeleteAsync();
        await deleting.CommitAsync();
        return await asking;
    }

    /// <summary>The Postgres backend this context's transaction runs on: the one whose locks others wait for.</summary>
    private static Task<int> BackendAsync(TennisDbContext db) =>
        db.Database.SqlQuery<int>($"""SELECT pg_backend_pid() AS "Value" """).SingleAsync();

    /// <summary>Whether anything still lets the Player in: a membership, a League request, or a place in a League.</summary>
    private async Task<bool> AnyEntryOfAsync(Guid playerId)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<TennisDbContext>();
        return await db.ClubMemberships.AnyAsync(m => m.PlayerId == playerId)
            || await db.LeagueJoinRequests.AnyAsync(r => r.PlayerId == playerId)
            || await db.LeagueParticipants.AnyAsync(p => p.PlayerId == playerId);
    }

    [Fact]
    public async Task Asking_to_join_a_Club_while_the_User_is_deleted_leaves_no_request()
    {
        var (clubId, _) = await ClubAsync();
        var email = $"racing-{Guid.NewGuid():N}@example.test";
        using var client = await factory.CreateSignedInClientAsync(email);
        var playerId = (await (await client.PostAsJsonAsync("/players", new { name = "Rae" })).Content.ReadFromJsonAsync<CreatePlayerResponse>())!.Id;
        var code = await factory.JoinCodeAsync(clubId);

        var asked = await AskWhileDeletingAsync(email, playerId, () => client.AskThroughJoinLinkAsync(code, playerId));

        Assert.Equal(HttpStatusCode.NotFound, asked.StatusCode);
        Assert.False(await AnyEntryOfAsync(playerId));
    }

    [Fact]
    public async Task Asking_to_join_a_League_while_the_User_is_deleted_leaves_no_request()
    {
        var (clubId, manager) = await ClubAsync();
        var leagueId = await NewLeagueAsync(manager, clubId, OneSetOf6);
        var ann = await MemberAsync(manager, clubId, "Ann");
        var email = (await MeAsync(ann.Client)).Email;

        var asked = await AskWhileDeletingAsync(
            email, ann.PlayerId, () => ann.Client.PostAsJsonAsync($"/leagues/{leagueId}/join-requests", new { playerId = ann.PlayerId }));

        Assert.Equal(HttpStatusCode.NotFound, asked.StatusCode);
        Assert.False(await AnyEntryOfAsync(ann.PlayerId));
    }

    [Fact]
    public async Task A_Manager_adding_a_Player_to_a_League_while_their_User_is_deleted_adds_no_Former_player()
    {
        var (clubId, manager) = await ClubAsync();
        var leagueId = await NewLeagueAsync(manager, clubId, OneSetOf6);
        var ann = await MemberAsync(manager, clubId, "Ann");
        var email = (await MeAsync(ann.Client)).Email;

        var added = await AskWhileDeletingAsync(email, ann.PlayerId, () => manager.PutAsync($"/leagues/{leagueId}/participants/{ann.PlayerId}", null));

        // In no Club once deleted, so not addable.
        Assert.Equal(HttpStatusCode.Conflict, added.StatusCode);
        Assert.False(await AnyEntryOfAsync(ann.PlayerId));
    }

    /// <summary>
    /// A save of default times and the deletion of its User queue for the Player's default-times lock, in either order.
    /// The save first writes its times and the deletion then removes them; the deletion first leaves the save a Former
    /// player, which it refuses. Either way none are left.
    /// </summary>
    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Default_times_saved_while_the_User_is_deleted_are_not_left_behind(bool deletionFirst)
    {
        using var client = await factory.CreateSignedInClientAsync($"racing-{Guid.NewGuid():N}@example.test");
        var created = await client.PostAsJsonAsync("/players", new { name = "Rae" });
        var playerId = (await created.Content.ReadFromJsonAsync<CreatePlayerResponse>())!.Id;
        var userId = await UserIdAsync(client);
        var admin = await factory.AdminClientAsync();
        Task<HttpResponseMessage> Save() =>
            client.PutAsJsonAsync($"/players/{playerId}/default-times", new { days = new[] { new { weekday = 1, from = "18:00", to = "22:00" } } });

        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<TennisDbContext>();
        Task<HttpResponseMessage> saving, deleting;
        await using (var holding = await db.Database.BeginTransactionAsync())
        {
            await AdvisoryLocks.TakeAsync(db, AdvisoryLock.DefaultTimes, playerId, CancellationToken.None);
            var holder = await BackendAsync(db);
            // Each queues for the lock in turn: the second starts once the first waits for it, and both wait before
            // it's let go. Postgres gives it to them in that order.
            if (deletionFirst)
            {
                deleting = admin.DeleteAsync($"/users/{userId}");
                await factory.WaitingOnAsync(holder);
                saving = Save();
            }
            else
            {
                saving = Save();
                await factory.WaitingOnAsync(holder);
                deleting = admin.DeleteAsync($"/users/{userId}");
            }

            await factory.WaitingOnAsync(holder, waiters: 2);
            await holding.CommitAsync();
        }

        var deleted = await deleting.WaitAsync(TimeSpan.FromSeconds(10));
        var saved = await saving.WaitAsync(TimeSpan.FromSeconds(10));
        Assert.False(await db.DefaultTimes.AnyAsync(t => t.PlayerId == playerId));
        Assert.Equal(HttpStatusCode.NoContent, deleted.StatusCode);
        Assert.Equal(deletionFirst ? HttpStatusCode.NotFound : HttpStatusCode.NoContent, saved.StatusCode);
    }

    [Fact]
    public async Task An_Admin_cant_delete_themselves_or_an_Admin_by_configuration_and_only_an_Admin_deletes()
    {
        var admin = await factory.AdminClientAsync();
        var own = await admin.DeleteAsync($"/users/{await UserIdAsync(admin)}");
        Assert.Equal("own-account", await ProblemTypeAsync(own, HttpStatusCode.Conflict));
        // Listed in Auth:AdminEmails beside the factory's Admin.
        using var configured = await factory.CreateSignedInClientAsync("someone@example.test");
        Assert.Equal("admin-by-setting", await ProblemTypeAsync(await DeleteUserAsync(await UserIdAsync(configured)), HttpStatusCode.Conflict));
        // One already gone changes nothing.
        Assert.Equal(HttpStatusCode.NoContent, (await DeleteUserAsync(Guid.NewGuid())).StatusCode);

        using var manager = await factory.CreateManagerClientAsync();
        using var target = await factory.CreateSignedInClientAsync();
        Assert.Equal(HttpStatusCode.Forbidden, (await manager.DeleteAsync($"/users/{await UserIdAsync(target)}")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await target.GetAsync("/players")).StatusCode);
    }
}
