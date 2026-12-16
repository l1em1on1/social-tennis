using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Auth.Contracts;
using SocialTennis.Api.Features.Leagues.Contracts;
using SocialTennis.Api.Features.Players.Contracts;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// The API's edges: sign-in races, input refused rather than failing, and
/// limits, each with a test that fails without its fix.
/// </summary>
public class HardeningTests(AuthTestFactory factory) : LeagueArrangements, IClassFixture<AuthTestFactory>
{
    protected override AuthTestFactory Host => factory;

    private static string NewEmail() => $"hardening-{Guid.NewGuid():N}@example.test";

    private async Task<string> RequestTokenAsync(HttpClient client, string email)
    {
        (await client.PostAsJsonAsync("/auth/magic-link", new { email })).EnsureSuccessStatusCode();
        return factory.Sender.TokenFor(email);
    }

    [Fact]
    public async Task Two_redemptions_of_one_link_at_the_same_moment_make_one_session()
    {
        using var client = factory.CreateClient();

        // A few rounds, so the two requests overlap at least once.
        for (var round = 0; round < 5; round++)
        {
            var token = await RequestTokenAsync(client, NewEmail());

            var responses = await Task.WhenAll(
                client.PostAsJsonAsync("/auth/sessions", new { token }),
                client.PostAsJsonAsync("/auth/sessions", new { token }));

            Assert.Single(responses, r => r.StatusCode == HttpStatusCode.OK);
            Assert.Single(responses, r => r.StatusCode == HttpStatusCode.Unauthorized);
        }
    }

    [Fact]
    public async Task Signing_in_with_one_link_makes_the_addresses_other_links_useless()
    {
        using var client = factory.CreateClient();
        var email = NewEmail();
        var older = await RequestTokenAsync(client, email);
        var newer = await RequestTokenAsync(client, email);

        (await client.PostAsJsonAsync("/auth/sessions", new { token = newer })).EnsureSuccessStatusCode();

        var reused = await client.PostAsJsonAsync("/auth/sessions", new { token = older });
        Assert.Equal(HttpStatusCode.Unauthorized, reused.StatusCode);
    }

    [Theory]
    [InlineData("{}")]
    [InlineData("""{"token":null}""")]
    [InlineData("""{"token":""}""")]
    public async Task Redeeming_without_a_token_is_a_401_not_a_500(string body)
    {
        using var client = factory.CreateClient();

        var response = await client.PostAsync(
            "/auth/sessions", new StringContent(body, MediaTypeHeaderValue.Parse("application/json")));

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task An_email_with_a_control_character_is_a_400_not_a_500()
    {
        using var client = factory.CreateClient();

        var response = await client.PostAsJsonAsync("/auth/magic-link", new { email = "nul\u0000@example.test" });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Theory]
    [InlineData("Sam\u0000")]
    [InlineData("Sam\nSmith")]
    public async Task A_Player_name_with_a_control_character_is_refused(string name)
    {
        using var client = await factory.CreateSignedInClientAsync();

        var response = await client.PostAsJsonAsync("/players", new { name });

        var problem = await response.Content.ReadFromJsonAsync<ValidationProblemDetails>();
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.True(problem!.Errors.ContainsKey("name"));
    }

    [Fact]
    public async Task A_Club_name_with_a_control_character_is_refused()
    {
        var admin = await factory.AdminClientAsync();

        var response = await admin.PostAsJsonAsync("/clubs", new { name = "Club\u0000" });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task A_Gender_number_outside_the_list_is_refused()
    {
        using var client = await factory.CreateSignedInClientAsync();

        var response = await client.PostAsJsonAsync("/players", new { name = "Sam", gender = 7 });

        var problem = await response.Content.ReadFromJsonAsync<ValidationProblemDetails>();
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.True(problem!.Errors.ContainsKey("gender"));
    }

    [Fact]
    public async Task A_number_sent_as_text_is_refused_naming_its_field()
    {
        var (clubId, manager) = await ClubAsync();
        using var _ = manager;

        var response = await manager.PostAsync(
            $"/clubs/{clubId}/courts",
            new StringContent("""{"number":"3","surface":"Astro","lights":false}""", MediaTypeHeaderValue.Parse("application/json")));

        var problem = await response.Content.ReadFromJsonAsync<ValidationProblemDetails>();
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.True(problem!.Errors.ContainsKey("number"));
    }

    [Fact]
    public async Task A_body_that_is_not_JSON_is_a_400_with_a_problem()
    {
        var (clubId, manager) = await ClubAsync();
        using var _ = manager;

        var response = await manager.PostAsync(
            $"/clubs/{clubId}/courts", new StringContent("{", MediaTypeHeaderValue.Parse("application/json")));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(400, (await response.Content.ReadFromJsonAsync<ProblemDetails>())!.Status);
    }

    [Theory]
    [InlineData("""{"number":3,"surface":}""")]
    [InlineData("""{"number":3,"surface":"Astro",}""")]
    public async Task Broken_JSON_after_a_good_property_names_no_field(string body)
    {
        var (clubId, manager) = await ClubAsync();
        using var _ = manager;

        var response = await manager.PostAsync(
            $"/clubs/{clubId}/courts", new StringContent(body, MediaTypeHeaderValue.Parse("application/json")));

        var problem = await response.Content.ReadFromJsonAsync<ValidationProblemDetails>();
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(400, problem!.Status);
        Assert.Empty(problem.Errors);
    }

    [Fact]
    public async Task A_role_in_the_path_works_in_any_case()
    {
        using var user = await factory.CreateSignedInClientAsync();
        var me = await MeAsync(user);
        var admin = await factory.AdminClientAsync();

        var granted = await admin.PutAsync($"/users/{me.UserId}/roles/admin", null);
        Assert.Equal(HttpStatusCode.NoContent, granted.StatusCode);
        Assert.True((await MeAsync(user)).Admin);

        var revoked = await admin.DeleteAsync($"/users/{me.UserId}/roles/ADMIN");
        Assert.Equal(HttpStatusCode.NoContent, revoked.StatusCode);
        Assert.False((await MeAsync(user)).Admin);
    }

    [Fact]
    public async Task A_Player_removed_from_a_Club_no_longer_sees_its_Leagues()
    {
        var (clubId, manager) = await ClubAsync();
        using var _ = manager;
        var leagueId = await CreateLeagueAsync(manager, clubId);
        var (player, playerId) = await ParticipantAsync(manager, clubId, leagueId, "Sam");
        using var __ = player;
        var before = await player.GetFromJsonAsync<GetPlayerLeaguesResponse>($"/players/{playerId}/leagues");
        Assert.Contains(before!.Leagues, l => l.Id == leagueId);

        (await manager.DeleteAsync($"/clubs/{clubId}/members/{playerId}")).EnsureSuccessStatusCode();

        var after = await player.GetFromJsonAsync<GetPlayerLeaguesResponse>($"/players/{playerId}/leagues");
        Assert.DoesNotContain(after!.Leagues, l => l.Id == leagueId);
    }

    [Fact]
    public async Task A_login_can_add_at_most_ten_Players()
    {
        using var client = await factory.CreateSignedInClientAsync();
        for (var i = 1; i <= Player.MaxPerUser; i++)
        {
            (await client.PostAsJsonAsync("/players", new { name = $"Player {i}" })).EnsureSuccessStatusCode();
        }

        var eleventh = await client.PostAsJsonAsync("/players", new { name = "One too many" });

        Assert.Equal(HttpStatusCode.Conflict, eleventh.StatusCode);
        var problem = await eleventh.Content.ReadFromJsonAsync<ProblemDetails>();
        Assert.Equal("player-limit", problem!.Type);
        Assert.Equal(Player.MaxPerUser, (await PlayersAsync(client)).Count);
    }

    [Fact]
    public async Task Players_a_Manager_added_count_towards_the_limit_and_a_Manager_can_still_add_more()
    {
        using var manager = await factory.CreateManagerClientAsync();
        var clubId = await factory.AClubIdAsync();
        var email = NewEmail();
        for (var i = 1; i <= Player.MaxPerUser; i++)
        {
            (await manager.PostAsJsonAsync($"/clubs/{clubId}/players", new { name = $"Junior {i}", email }))
                .EnsureSuccessStatusCode();
        }

        using var parent = await factory.CreateSignedInClientAsync(email);
        var ownAdd = await parent.PostAsJsonAsync("/players", new { name = "One more" });

        Assert.Equal(HttpStatusCode.Conflict, ownAdd.StatusCode);
        Assert.Equal("player-limit", (await ownAdd.Content.ReadFromJsonAsync<ProblemDetails>())!.Type);

        var managerAdd = await manager.PostAsJsonAsync($"/clubs/{clubId}/players", new { name = "Junior 11", email });
        Assert.Equal(HttpStatusCode.Created, managerAdd.StatusCode);
        Assert.Equal(Player.MaxPerUser + 1, (await PlayersAsync(parent)).Count);
    }

    [Fact]
    public async Task A_session_stops_working_when_it_expires()
    {
        var clock = new MovableClock(DateTimeOffset.UtcNow);
        using var timed = factory.WithWebHostBuilder(builder => builder.ConfigureServices(services =>
        {
            services.RemoveAll<TimeProvider>();
            services.AddSingleton<TimeProvider>(clock);
        }));
        using var client = timed.CreateClient();
        var email = NewEmail();
        (await client.PostAsJsonAsync("/auth/magic-link", new { email })).EnsureSuccessStatusCode();
        var redeemed = await client.PostAsJsonAsync("/auth/sessions", new { token = factory.Sender.TokenFor(email) });
        var session = await redeemed.Content.ReadFromJsonAsync<RedeemMagicLinkResponse>();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", session!.Token);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/auth/me")).StatusCode);

        clock.Now = session.ExpiresAt.AddSeconds(1);

        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/auth/me")).StatusCode);
    }

    /// <summary>A clock the test moves by hand (ADR-0016: time comes from the injected TimeProvider).</summary>
    private sealed class MovableClock(DateTimeOffset now) : TimeProvider
    {
        public DateTimeOffset Now { get; set; } = now;

        public override DateTimeOffset GetUtcNow() => Now;
    }
}
