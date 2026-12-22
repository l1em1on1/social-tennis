using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Auth.Contracts;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>Signing in with the code in the email, in place of its link (ADR-0004).</summary>
public class SignInCodeTests(AuthTestFactory factory) : IClassFixture<AuthTestFactory>
{
    private static string UniqueEmail() => $"code-{Guid.NewGuid():N}@example.test";

    /// <summary>Asks for the email, and returns what the browser that asked is given.</summary>
    private static async Task<MagicLinkResponse> AskAsync(HttpClient client, string email)
    {
        var response = await client.PostAsJsonAsync("/auth/magic-link", new { email });
        Assert.Equal(HttpStatusCode.Accepted, response.StatusCode);
        var asked = await response.Content.ReadFromJsonAsync<MagicLinkResponse>();
        Assert.NotNull(asked);
        return asked;
    }

    private static Task<HttpResponseMessage> TryAsync(HttpClient client, string requestKey, string code) =>
        client.PostAsJsonAsync("/auth/sessions/code", new { requestKeys = new[] { requestKey }, code });

    /// <summary>Eight digits that aren't the emailed code.</summary>
    private static string WrongFor(string code) => code.StartsWith('1') ? "2222 2222" : "1111 1111";

    [Fact]
    public async Task The_emailed_code_signs_in_the_browser_that_asked()
    {
        using var client = factory.CreateClient();
        var email = UniqueEmail();
        var asked = await AskAsync(client, email);

        var response = await TryAsync(client, asked.RequestKey, factory.Sender.CodeFor(email));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var session = await response.Content.ReadFromJsonAsync<RedeemMagicLinkResponse>();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", session!.Token);
        var me = await client.GetFromJsonAsync<GetCurrentUserResponse>("/auth/me");
        Assert.Equal(email, me!.Email);
    }

    [Fact]
    public async Task The_code_works_with_or_without_its_space()
    {
        using var client = factory.CreateClient();
        var email = UniqueEmail();
        var asked = await AskAsync(client, email);

        var typed = factory.Sender.CodeFor(email).Replace(" ", "", StringComparison.Ordinal);

        Assert.Equal(HttpStatusCode.OK, (await TryAsync(client, asked.RequestKey, typed)).StatusCode);
    }

    [Fact]
    public async Task The_link_and_the_code_use_each_other_up()
    {
        using var client = factory.CreateClient();
        var byCode = UniqueEmail();
        var asked = await AskAsync(client, byCode);
        var code = factory.Sender.CodeFor(byCode);
        Assert.Equal(HttpStatusCode.OK, (await TryAsync(client, asked.RequestKey, code)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await TryAsync(client, asked.RequestKey, code)).StatusCode);
        var link = await client.PostAsJsonAsync("/auth/sessions", new { token = factory.Sender.TokenFor(byCode) });
        Assert.Equal(HttpStatusCode.Unauthorized, link.StatusCode);

        var byLink = UniqueEmail();
        asked = await AskAsync(client, byLink);
        link = await client.PostAsJsonAsync("/auth/sessions", new { token = factory.Sender.TokenFor(byLink) });
        Assert.Equal(HttpStatusCode.OK, link.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await TryAsync(client, asked.RequestKey, factory.Sender.CodeFor(byLink))).StatusCode);
    }

    [Fact]
    public async Task A_code_works_only_with_its_own_request()
    {
        using var client = factory.CreateClient();
        var email = UniqueEmail();
        await AskAsync(client, email);
        var code = factory.Sender.CodeFor(email);
        var another = await AskAsync(client, UniqueEmail());

        Assert.Equal(HttpStatusCode.Unauthorized, (await TryAsync(client, another.RequestKey, code)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await TryAsync(client, "not-a-request", code)).StatusCode);
    }

    [Fact]
    public async Task After_too_many_tries_the_right_code_is_refused_and_the_link_still_works()
    {
        using var client = factory.CreateClient();
        var email = UniqueEmail();
        var asked = await AskAsync(client, email);
        var code = factory.Sender.CodeFor(email);
        for (var i = 0; i < SignInCodes.MaxTries; i++)
        {
            Assert.Equal(HttpStatusCode.Unauthorized, (await TryAsync(client, asked.RequestKey, WrongFor(code))).StatusCode);
        }

        Assert.Equal(HttpStatusCode.Unauthorized, (await TryAsync(client, asked.RequestKey, code)).StatusCode);

        var link = await client.PostAsJsonAsync("/auth/sessions", new { token = factory.Sender.TokenFor(email) });
        Assert.Equal(HttpStatusCode.OK, link.StatusCode);
    }

    [Fact]
    public async Task Tries_made_at_once_are_each_counted()
    {
        using var client = factory.CreateClient();
        var email = UniqueEmail();
        var asked = await AskAsync(client, email);
        var wrong = WrongFor(factory.Sender.CodeFor(email));

        await Task.WhenAll(Enumerable.Range(0, SignInCodes.MaxTries * 2).Select(_ => TryAsync(client, asked.RequestKey, wrong)));

        await using var scope = factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<TennisDbContext>();
        Assert.Equal(SignInCodes.MaxTries, await db.MagicLinkTokens.Where(t => t.Email == email).Select(t => t.CodeTries).SingleAsync());
    }

    [Fact]
    public async Task The_code_sent_twice_at_once_makes_one_session()
    {
        using var client = factory.CreateClient();
        var email = UniqueEmail();
        var asked = await AskAsync(client, email);
        var code = factory.Sender.CodeFor(email);

        var responses = await Task.WhenAll(TryAsync(client, asked.RequestKey, code), TryAsync(client, asked.RequestKey, code));

        Assert.Single(responses, r => r.StatusCode == HttpStatusCode.OK);
        Assert.Single(responses, r => r.StatusCode == HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task An_expired_code_is_refused()
    {
        var clock = new ClockedTestFactory.MovableClock(DateTimeOffset.UtcNow);
        using var clocked = factory.WithWebHostBuilder(builder => builder.ConfigureServices(services =>
        {
            services.RemoveAll<TimeProvider>();
            services.AddSingleton<TimeProvider>(clock);
        }));
        using var client = clocked.CreateClient();
        var email = UniqueEmail();
        var asked = await AskAsync(client, email);

        clock.Now = asked.ExpiresAt.AddSeconds(1);

        Assert.Equal(HttpStatusCode.Unauthorized, (await TryAsync(client, asked.RequestKey, factory.Sender.CodeFor(email))).StatusCode);
    }

    // The answer must not say that no email went, which would say the address has links already.
    [Fact]
    public async Task An_address_at_its_quota_gets_an_answer_like_any_other()
    {
        using var limited = factory.WithWebHostBuilder(builder => builder.UseSetting("Auth:MaxLiveMagicLinksPerAddress", "1"));
        using var client = limited.CreateClient();
        var email = UniqueEmail();
        var sent = await AskAsync(client, email);
        var notSent = await AskAsync(client, email);

        Assert.Equal(1, factory.Sender.SentTo(email));
        Assert.Equal(sent.RequestKey.Length, notSent.RequestKey.Length);
        Assert.NotEqual(sent.RequestKey, notSent.RequestKey);
        Assert.Equal(HttpStatusCode.Unauthorized, (await TryAsync(client, notSent.RequestKey, factory.Sender.CodeFor(email))).StatusCode);
    }

    // Asking once too often sends nothing, and the last email that did go must still have a code that works.
    [Fact]
    public async Task A_code_works_with_any_of_the_browsers_requests()
    {
        using var client = factory.CreateClient();
        var email = UniqueEmail();
        var asked = await AskAsync(client, email);
        var later = await AskAsync(client, UniqueEmail());

        var response = await client.PostAsJsonAsync(
            "/auth/sessions/code",
            new { requestKeys = new[] { "never-sent", later.RequestKey, asked.RequestKey }, code = factory.Sender.CodeFor(email) });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task A_request_out_of_tries_stays_so_beside_one_with_tries_left()
    {
        using var client = factory.CreateClient();
        var email = UniqueEmail();
        var spent = await AskAsync(client, email);
        var code = factory.Sender.CodeFor(email);
        for (var i = 0; i < SignInCodes.MaxTries; i++)
        {
            await TryAsync(client, spent.RequestKey, WrongFor(code));
        }

        var fresh = await AskAsync(client, email);
        var response = await client.PostAsJsonAsync("/auth/sessions/code", new { requestKeys = new[] { fresh.RequestKey, spent.RequestKey }, code });

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Theory]
    [InlineData("{}")]
    [InlineData("""{"requestKeys":null,"code":null}""")]
    [InlineData("""{"requestKeys":[null,""],"code":"1111 1111"}""")]
    public async Task Nothing_to_go_on_is_the_same_401(string body)
    {
        using var client = factory.CreateClient();
        using var content = new StringContent(body, MediaTypeHeaderValue.Parse("application/json"));

        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsync("/auth/sessions/code", content)).StatusCode);
    }
}
