using System.Buffers.Text;
using System.Collections.Concurrent;
using System.Net;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Notifications.Contracts;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>Notifications pushed to the devices Users turn on: who gets one, what it says, and what removes a device.</summary>
public partial class NotificationsTests
{
    /// <summary>Stands in for the browsers' push services: keeps each push, and answers as the test says for a device.</summary>
    private sealed class PushService : HttpMessageHandler
    {
        public static readonly string SigningKey = NewSigningKey();

        public ConcurrentQueue<(string Address, string? Topic, string? Authorization, byte[] Body)> Pushes { get; } = new();

        public ConcurrentDictionary<string, HttpStatusCode> Answers { get; } = new();

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            var address = request.RequestUri!.AbsoluteUri;
            Pushes.Enqueue((
                address,
                request.Headers.TryGetValues("Topic", out var topic) ? topic.Single() : null,
                request.Headers.Authorization?.ToString(),
                await request.Content!.ReadAsByteArrayAsync(cancellationToken)));
            return new HttpResponseMessage(Answers.GetValueOrDefault(address, HttpStatusCode.Created));
        }

        private static string NewSigningKey()
        {
            using var key = ECDsa.Create(ECCurve.NamedCurves.nistP256);
            return Convert.ToBase64String(key.ExportPkcs8PrivateKey());
        }
    }

    /// <summary>A browser that has subscribed to push: its address, and the keys it reads a push with.</summary>
    private sealed class Browser
    {
        private readonly ECDiffieHellman key = ECDiffieHellman.Create(ECCurve.NamedCurves.nistP256);
        private readonly byte[] secret = RandomNumberGenerator.GetBytes(16);

        public string Address { get; } = $"https://fcm.googleapis.com/fcm/send/{Guid.NewGuid():N}";

        public object Subscription => new { endpoint = Address, p256dh = Base64Url.EncodeToString(PublicKey), auth = Base64Url.EncodeToString(secret) };

        private byte[] PublicKey
        {
            get
            {
                var point = key.ExportParameters(includePrivateParameters: false).Q;
                return [4, .. point.X!, .. point.Y!];
            }
        }

        /// <summary>The message in a push, decrypted as a browser does (RFC 8291, section 3.4; its framing, RFC 8188, section 2.1).</summary>
        public JsonElement Read(byte[] body)
        {
            var (salt, sender, sealedText) = (body[..16], body[21..86], body[86..]);
            using var senderKey = ECDiffieHellman.Create(new ECParameters
            {
                Curve = ECCurve.NamedCurves.nistP256,
                Q = new ECPoint { X = sender[1..33], Y = sender[33..] },
            });
            var shared = key.DeriveRawSecretAgreement(senderKey.PublicKey);
            var input = HKDF.DeriveKey(HashAlgorithmName.SHA256, shared, 32, secret, [.. "WebPush: info\0"u8, .. PublicKey, .. sender]);
            var contentKey = HKDF.DeriveKey(HashAlgorithmName.SHA256, input, 16, salt, "Content-Encoding: aes128gcm\0"u8.ToArray());
            var nonce = HKDF.DeriveKey(HashAlgorithmName.SHA256, input, 12, salt, "Content-Encoding: nonce\0"u8.ToArray());

            var text = new byte[sealedText.Length - 16];
            using var aes = new AesGcm(contentKey, 16);
            aes.Decrypt(nonce, sealedText[..^16], sealedText[^16..], text);
            // The last record ends with a 2, then any padding.
            return JsonSerializer.Deserialize<JsonElement>(Encoding.UTF8.GetString(text).TrimEnd('\0').TrimEnd('\u0002'));
        }
    }

    private static async Task<Browser> TurnOnAsync(HttpClient client, Browser? browser = null)
    {
        browser ??= new Browser();
        Assert.Equal(HttpStatusCode.NoContent, (await client.PutAsJsonAsync("/notifications/device", browser.Subscription)).StatusCode);
        return browser;
    }

    private static async Task<GetPushDeviceResponse> DeviceAsync(HttpClient client) =>
        (await client.GetFromJsonAsync<GetPushDeviceResponse>("/notifications/device"))!;

    /// <summary>The User who has this device on, if anyone.</summary>
    private static async Task<Guid?> HolderAsync(Factory factory, Browser browser)
    {
        await using var scope = factory.Services.CreateAsyncScope();
        return await scope.ServiceProvider.GetRequiredService<TennisDbContext>().PushDevices
            .Where(d => d.Endpoint == browser.Address)
            .Select(d => (Guid?)d.UserId)
            .SingleOrDefaultAsync();
    }

    [Fact]
    public async Task An_agreed_date_is_pushed_to_each_device_of_the_other_player_naming_nobody()
    {
        var push = new PushService();
        await using var factory = new Factory { Push = push };
        var game = await GameAsync(factory);
        var (una, vic) = (game.Members[0], game.Members[1]);
        await TurnOnAsync(una.Client);
        Browser[] vics = [await TurnOnAsync(vic.Client), await TurnOnAsync(await factory.CreateSignedInClientAsync(vic.Email))];

        Assert.Equal(HttpStatusCode.NoContent, (await ArrangeAsync(una, game.GameId, Day(7, 20), court: "Court 6")).StatusCode);
        await factory.DisposeAsync();

        Assert.Equal(vics.Select(b => b.Address).Order(), push.Pushes.Select(p => p.Address).Order());
        foreach (var sent in push.Pushes)
        {
            var message = vics.Single(b => b.Address == sent.Address).Read(sent.Body);
            Assert.Equal(
                $$"""{"title":"A game date has been agreed","path":"/games/{{game.GameId}}","tag":"{{sent.Topic}}"}""", message.GetRawText());
            Assert.Equal(game.GameId.ToString("N"), sent.Topic);
            Assert.StartsWith("vapid ", sent.Authorization, StringComparison.OrdinalIgnoreCase);
        }
    }

    [Fact]
    public async Task A_cleared_date_is_pushed_too_in_place_of_the_agreed_one_naming_nobody()
    {
        var push = new PushService();
        await using var factory = new Factory { Push = push };
        var game = await GameAsync(factory);
        var (una, vic) = (game.Members[0], game.Members[1]);
        var device = await TurnOnAsync(vic.Client);

        await AgreeAsync(una, game.GameId, 20);
        await UntilAsync(() => Task.FromResult(push.Pushes.Count == 1));
        (await ArrangeAsync(una, game.GameId, null)).EnsureSuccessStatusCode();
        await factory.DisposeAsync();

        Assert.Equal(2, push.Pushes.Count);
        var cleared = push.Pushes.Last();
        Assert.Equal(
            $$"""{"title":"A game date has been cleared","path":"/games/{{game.GameId}}","tag":"{{cleared.Topic}}"}""", device.Read(cleared.Body).GetRawText());
        // The same topic as the agreed one's, so a phone that was off shows only this.
        Assert.Equal(game.GameId.ToString("N"), cleared.Topic);
    }

    [Fact]
    public async Task A_device_that_has_gone_is_deleted_and_one_that_fails_is_kept_and_neither_stops_the_rest()
    {
        var push = new PushService();
        await using var factory = new Factory { Push = push };
        var game = await GameAsync(factory);
        var (una, vic) = (game.Members[0], game.Members[1]);
        var devices = new List<Browser>();
        foreach (var answer in new[] { HttpStatusCode.Gone, HttpStatusCode.NotFound, HttpStatusCode.TooManyRequests, HttpStatusCode.Created })
        {
            var browser = await TurnOnAsync(await factory.CreateSignedInClientAsync(vic.Email));
            push.Answers[browser.Address] = answer;
            devices.Add(browser);
        }

        await AgreeAsync(una, game.GameId, 20);
        await UntilAsync(async () => push.Pushes.Count == 4 && await HolderAsync(factory, devices[0]) is null && await HolderAsync(factory, devices[1]) is null);

        Assert.Equal(vic.UserId, await HolderAsync(factory, devices[2]));
        Assert.Equal(vic.UserId, await HolderAsync(factory, devices[3]));
        await UntilAsync(() => Task.FromResult(!factory.Log.Errors.IsEmpty));
        var error = Assert.Single(factory.Log.Errors);
        Assert.Contains("429", error);
        Assert.DoesNotContain("https://", error);
    }

    private static async Task UntilAsync(Func<Task<bool>> met)
    {
        var deadline = DateTimeOffset.UtcNow.AddSeconds(30);
        while (!await met())
        {
            Assert.True(DateTimeOffset.UtcNow < deadline, "Not in time.");
            await Task.Delay(TimeSpan.FromMilliseconds(20));
        }
    }

    [Fact]
    public async Task Turning_a_device_off_signing_out_and_deleting_the_account_each_remove_it()
    {
        await using var factory = new Factory { Push = new PushService() };
        var email = $"devices-{Guid.NewGuid():N}@example.test";
        HttpClient[] sessions = [.. await SessionsAsync(factory, email, 3)];
        Browser[] browsers = [await TurnOnAsync(sessions[0]), await TurnOnAsync(sessions[1]), await TurnOnAsync(sessions[2])];
        var userId = await HolderAsync(factory, browsers[0]);
        Assert.NotNull(userId);

        Assert.Equal(HttpStatusCode.NoContent, (await sessions[0].DeleteAsync("/notifications/device")).StatusCode);
        Assert.Null(await HolderAsync(factory, browsers[0]));
        Assert.False((await DeviceAsync(sessions[0])).On);

        (await sessions[1].DeleteAsync("/auth/sessions/current")).EnsureSuccessStatusCode();
        Assert.Null(await HolderAsync(factory, browsers[1]));

        // The other browser is as it was.
        Assert.True((await DeviceAsync(sessions[2])).On);
        (await (await factory.AdminClientAsync()).DeleteAsync($"/users/{userId}")).EnsureSuccessStatusCode();
        Assert.Null(await HolderAsync(factory, browsers[2]));
    }

    private static async Task<List<HttpClient>> SessionsAsync(Factory factory, string email, int count)
    {
        var sessions = new List<HttpClient>();
        for (var i = 0; i < count; i++)
        {
            sessions.Add(await factory.CreateSignedInClientAsync(email));
        }
        return sessions;
    }

    [Fact]
    public async Task A_device_outlives_its_expired_session_and_goes_with_the_next_that_takes_it_over()
    {
        await using var factory = new Factory { Push = new PushService() };
        var browser = await TurnOnAsync(await factory.CreateSignedInClientAsync());
        var userId = await HolderAsync(factory, browser);

        // As the nightly clean-up does (PurgeTokensJob), for this session alone: the tests share one database.
        await using (var scope = factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<TennisDbContext>();
            Assert.Equal(1, await db.SessionTokens.Where(s => s.UserId == userId).ExecuteDeleteAsync());
        }

        Assert.NotNull(userId);
        Assert.Equal(userId, await HolderAsync(factory, browser));

        // Someone signs in on that browser, which gives its subscription again, and signs out.
        var next = await factory.CreateSignedInClientAsync();
        await TurnOnAsync(next, browser);
        (await next.DeleteAsync("/auth/sessions/current")).EnsureSuccessStatusCode();
        Assert.Null(await HolderAsync(factory, browser));
    }

    [Fact]
    public async Task A_device_is_whoevers_signed_in_on_it_last_and_a_session_has_one()
    {
        await using var factory = new Factory { Push = new PushService() };
        var (first, second) = (await factory.CreateSignedInClientAsync(), await factory.CreateSignedInClientAsync());
        var browser = await TurnOnAsync(first);
        var before = await HolderAsync(factory, browser);

        await TurnOnAsync(second, browser);

        Assert.NotEqual(before, await HolderAsync(factory, browser));
        Assert.False((await DeviceAsync(first)).On);
        Assert.True((await DeviceAsync(second)).On);

        // The browser changed its address: the old one goes.
        var renewed = await TurnOnAsync(second);
        Assert.Null(await HolderAsync(factory, browser));
        Assert.NotNull(await HolderAsync(factory, renewed));
    }

    [Fact]
    public async Task The_key_a_browser_needs_is_there_only_when_push_is_set_up()
    {
        await using var without = new Factory();
        Assert.Equal(new GetPushDeviceResponse(false, null), await DeviceAsync(await without.CreateSignedInClientAsync()));

        await using var with = new Factory { Push = new PushService() };
        var key = (await DeviceAsync(await with.CreateSignedInClientAsync())).PublicKey;
        Assert.Equal(65, Base64Url.DecodeFromChars(key).Length);
    }

    [Theory]
    [InlineData("https://example.test/push", null, null, "endpoint")]
    [InlineData(null, "AAAA", null, "p256dh")]
    [InlineData(null, null, "AAAA", "auth")]
    public async Task A_subscription_no_browser_would_give_is_refused(string? endpoint, string? p256dh, string? auth, string field)
    {
        await using var factory = new Factory();
        var client = await factory.CreateSignedInClientAsync();

        var refused = await client.PutAsJsonAsync("/notifications/device", new
        {
            endpoint = endpoint ?? "https://fcm.googleapis.com/fcm/send/a",
            p256dh = p256dh ?? Base64Url.EncodeToString(new byte[65]),
            auth = auth ?? Base64Url.EncodeToString(new byte[16]),
        });

        Assert.Equal(HttpStatusCode.BadRequest, refused.StatusCode);
        var errors = (await refused.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("errors");
        Assert.Equal([field], errors.EnumerateObject().Select(e => e.Name));
    }
}
