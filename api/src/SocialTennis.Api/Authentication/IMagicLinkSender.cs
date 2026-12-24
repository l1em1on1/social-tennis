using Microsoft.Extensions.Options;
using SocialTennis.Api.Email;

namespace SocialTennis.Api.Authentication;

/// <summary>
/// Delivery seam for magic links: the call site hands over an address, a
/// link and its code, and knows nothing about the transport. Email is the only transport in
/// v1 (ADR-0004); SMS would be a second implementation.
/// </summary>
public interface IMagicLinkSender
{
    /// <exception cref="EmailDeliveryException">The link could not be sent.</exception>
    Task SendAsync(string email, string link, string code, CancellationToken cancellationToken);
}

/// <summary>
/// Writes the sign-in email with <see cref="EmailTemplate"/> and hands it to <see cref="IEmailSender"/>, which
/// is the log in dev and a mail provider in production. It links to the
/// privacy notice on the same site: a Manager may have added the person
/// before they ever signed in. It isn't a notification, so it has no link to turn emails off.
/// </summary>
public class EmailMagicLinkSender(IEmailSender emailSender, IOptions<AuthOptions> authOptions) : IMagicLinkSender
{
    public Task SendAsync(string email, string link, string code, CancellationToken cancellationToken)
    {
        var minutes = authOptions.Value.MagicLinkLifetimeMinutes;

        // The link is the button's, so in plain text it's the first address, on a line of its own: the dev log and
        // the tests read it from there. As sent, never re-escaped through Uri.
        var body = EmailTemplate.Write(
            new Uri(new Uri(link), "/"),
            "Here's your sign-in link",
            // Who it's from and why they got it come first, for them and for a spam filter.
            [
                "Hits & Giggles is the app for tennis club leagues and socials. You're getting this email because someone asked to sign in with your address.",
                $"If that was you, tap Sign in below. It works once, for the next {minutes} minutes.",
                "Or type this code into the page where you asked for this email:",
                SignInCodes.ForReading(code),
                "Keep the code to yourself: we'll never ask you for it. Didn't ask for this email? You can ignore it.",
            ],
            new EmailButton("Sign in", link),
            canTurnOff: false);

        return emailSender.SendAsync(
            new OutgoingEmail(email, "Your sign-in link for Hits & Giggles", body.PlainText, body.Html),
            cancellationToken);
    }
}
