using System.Net;
using System.Text.Json;
using Lib.Net.Http.WebPush;
using Lib.Net.Http.WebPush.Authentication;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Notifications;

/// <summary>Nothing is tried again: the news is in the app as well.</summary>
public sealed class PushChannel(
    TennisDbContext db,
    IHttpClientFactory clients,
    IOptions<PushOptions> options,
    IOptions<AuthOptions> authOptions,
    ILogger<PushChannel> logger) : INotificationChannel
{
    public const string ClientName = "push";

    /// <summary>How long a push service keeps one for a phone that's off.</summary>
    private static readonly TimeSpan KeptFor = TimeSpan.FromDays(3);

    public DeliveryChannel Channel => DeliveryChannel.Push;

    public async Task DeliverAsync(NotificationMessage message, IReadOnlyList<NotificationRecipient> recipients, CancellationToken cancellationToken)
    {
        if (options.Value.Keys() is not { } keys)
        {
            logger.LogInformation("Push:SigningKey isn't set, so nothing was pushed");
            return;
        }

        Guid[] userIds = [.. recipients.Select(r => r.UserId)];
        var devices = await db.PushDevices.AsNoTracking().Where(d => userIds.Contains(d.UserId)).ToListAsync(cancellationToken);
        if (devices.Count == 0)
        {
            return;
        }

        using var authentication = new VapidAuthentication(keys.Public, keys.Private) { Subject = Site() };
        // The library waits as long as a busy service asks, over and over, unless told not to: the queue would wait too.
        var service = new PushServiceClient(clients.CreateClient(ClientName)) { AutoRetryAfter = false };
        // A later one about the same thing replaces it: one still waiting for the phone by its topic, one on show by its tag.
        var topic = TopicOf(message.Subject);
        var push = new PushMessage(JsonSerializer.Serialize(new { title = message.LockScreen, path = message.Link?.Path, tag = topic }, JsonSerializerOptions.Web))
        {
            TimeToLive = (int)KeptFor.TotalSeconds,
            Topic = topic,
        };

        foreach (var device in devices)
        {
            await SendAsync(service, authentication, push, device, cancellationToken);
        }
    }

    /// <summary>
    /// At most 32 characters, so one of two ids has the second half of each. An invitation, a League's news and a Club's
    /// no have none, so a later one doesn't replace them.
    /// </summary>
    private static string? TopicOf(NotificationSubject subject) => subject switch
    {
        { GameId: { } gameId, PlayerId: { } playerId } => Halves(gameId, playerId),
        { ClubId: { } clubId, PlayerId: { } playerId } => Halves(clubId, playerId),
        { GameId: { } gameId } => gameId.ToString("N"),
        // Those who run a Social may be on its list too: its Club's half keeps the two apart.
        { SocialId: { } socialId, ClubId: { } clubId, WeekDate: { } date } => $"{socialId.ToString("N")[..12]}{clubId.ToString("N")[..12]}{date:yyyyMMdd}",
        { SocialId: { } socialId, WeekDate: { } date } => OfWeek(socialId, date),
        { CoachingSessionId: { } sessionId, WeekDate: { } date } => OfWeek(sessionId, date),
        { ChallengeId: { } challengeId } => challengeId.ToString("N"),
        _ => null,
    };

    private static string OfWeek(Guid id, DateOnly date) => $"{id.ToString("N")[..24]}{date:yyyyMMdd}";

    private static string Halves(Guid first, Guid second) => $"{first.ToString("N")[16..]}{second.ToString("N")[16..]}";

    private async Task SendAsync(
        PushServiceClient service, VapidAuthentication authentication, PushMessage push, PushDevice device, CancellationToken cancellationToken)
    {
        var subscription = new PushSubscription { Endpoint = device.Endpoint };
        subscription.SetKey(PushEncryptionKeyName.P256DH, device.PublicKey);
        subscription.SetKey(PushEncryptionKeyName.Auth, device.AuthSecret);
        try
        {
            await service.RequestPushMessageDeliveryAsync(subscription, push, authentication, cancellationToken);
        }
        catch (PushServiceClientException exception) when (exception.StatusCode is HttpStatusCode.NotFound or HttpStatusCode.Gone)
        {
            // By its address too: turned on again meanwhile, it has a new one.
            await db.PushDevices.Where(d => d.Id == device.Id && d.Endpoint == device.Endpoint).ExecuteDeleteAsync(cancellationToken);
            logger.LogInformation("A device of User {UserId} has gone, so it was deleted", device.UserId);
        }
        catch (PushServiceClientException exception)
        {
            // The status alone: the exception carries the device's address.
            logger.LogError("The push service answered {Status} for a device of User {UserId}", (int)exception.StatusCode, device.UserId);
        }
        catch (Exception exception) when (!cancellationToken.IsCancellationRequested)
        {
            logger.LogError(exception, "A device of User {UserId} couldn't be sent to", device.UserId);
        }
    }

    /// <summary>
    /// The contact a push service asks for (RFC 8292, "sub"). Only https will do, so none in local dev.
    /// </summary>
    private string? Site()
    {
        var site = new Uri(new Uri(authOptions.Value.VerifyUrlBase), "/");
        return site.Scheme == Uri.UriSchemeHttps ? site.AbsoluteUri : null;
    }
}
