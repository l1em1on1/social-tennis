using Microsoft.Extensions.Options;
using SocialTennis.Api.Email;

namespace SocialTennis.Api.Authentication;

/// <summary>
/// Delivery seam for magic links: the call site hands over an address and a
/// link and knows nothing about the transport. Email is the only transport in
/// v1 (ADR-0004); SMS would be a second implementation.
/// </summary>
public interface IMagicLinkSender
{
    /// <exception cref="EmailDeliveryException">The link could not be sent.</exception>
    Task SendAsync(string email, string link, CancellationToken cancellationToken);
}

/// <summary>
/// Writes the sign-in email with <see cref="EmailTemplate"/> and hands it to <see cref="IEmailSender"/>, which
/// is the log in dev and a mail provider in production. It links to the
/// privacy notice on the same site (#51): a Manager may have added the person
/// before they ever signed in. It isn't a notification, so it has no link to turn emails off.
/// </summary>
public class EmailMagicLinkSender(IEmailSender emailSender, IOptions<AuthOptions> authOptions) : IMagicLinkSender
{
    public Task SendAsync(string email, string link, CancellationToken cancellationToken)
    {
        var minutes = authOptions.Value.MagicLinkLifetimeMinutes;

        // The link is the button's, so in plain text it's the first address, on a line of its own: the dev log and
        // the tests read it from there. As sent, never re-escaped through Uri.
        var body = EmailTemplate.Write(
            new Uri(new Uri(link), "/"),
            "Here's your sign-in link",
            // The owner's words for this email (docs/tone-of-voice.md, #299), ending in a full stop here: the link is a
            // paragraph further on, under the template's button.
            [$"Tap the link below to sign in to Hits & Giggles. It works once, for the next {minutes} minutes.", "Didn't ask for it? You can ignore this email."],
            new EmailButton("Sign in", link),
            canTurnOff: false);

        return emailSender.SendAsync(
            new OutgoingEmail(email, "Your sign-in link for Hits & Giggles", body.PlainText, body.Html),
            cancellationToken);
    }
}
