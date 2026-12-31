using SocialTennis.Api.Email;
using SocialTennis.Api.Words;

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
/// It links to the privacy notice: a Manager may have added the person before they ever signed in. Not a notification,
/// so it has no link to turn emails off.
/// </summary>
public class EmailMagicLinkSender(IEmailSender emailSender) : IMagicLinkSender
{
    public Task SendAsync(string email, string link, string code, CancellationToken cancellationToken)
    {
        // The link is the button's, so in plain text it's the first address, on a line of its own: the dev log and
        // the tests read it from there. As sent, never re-escaped through Uri.
        var body = EmailTemplate.Write(
            new Uri(new Uri(link), "/"),
            EmailWords.SignInHeading,
            EmailWords.SignIn(SignInCodes.ForReading(code)),
            new EmailButton(EmailWords.SignInButton, link),
            canTurnOff: false);

        return emailSender.SendAsync(
            new OutgoingEmail(email, EmailWords.SignInSubject, body.PlainText, body.Html),
            cancellationToken);
    }
}
