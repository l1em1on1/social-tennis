using System.Buffers.Text;
using FluentValidation;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Notifications.Contracts;

/// <summary>A browser's push subscription, as its <c>PushSubscription.toJSON()</c> has it, its two keys unwrapped.</summary>
/// <param name="Endpoint">The device's address at its push service: one of the browsers' own (<see cref="PushServices"/>).</param>
/// <param name="P256dh">Its public key, base64url.</param>
/// <param name="Auth">Its shared secret, base64url.</param>
public record SetPushDeviceRequest(string Endpoint, string P256dh, string Auth)
{
    public sealed class Validator : AbstractValidator<SetPushDeviceRequest>
    {
        public Validator()
        {
            RuleFor(request => request.Endpoint)
                .Must(endpoint => endpoint is { Length: <= PushDevice.MaxEndpointLength } && PushServices.Serves(endpoint))
                .WithMessage("That isn't an address at a push service we know.")
                .OverridePropertyName("endpoint");
            // Sizes from RFC 8291: an uncompressed P-256 point, and 16 random bytes.
            RuleFor(request => request.P256dh)
                .Must(key => IsKey(key, 65))
                .WithMessage("That isn't a push subscription's public key.")
                .OverridePropertyName("p256dh");
            RuleFor(request => request.Auth)
                .Must(key => IsKey(key, 16))
                .WithMessage("That isn't a push subscription's secret.")
                .OverridePropertyName("auth");
        }

        private static bool IsKey(string? key, int bytes) => Base64Url.IsValid(key, out var length) && length == bytes && key!.Length < 100;
    }
}
