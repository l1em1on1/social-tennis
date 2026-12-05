using System.Net;

namespace SocialTennis.Api.Email;

/// <summary>An email's one button: its words, and the address it opens.</summary>
/// <param name="Url">The address as it's sent, escaped (<see cref="Uri.AbsoluteUri"/>), never unescaped by <c>ToString</c>.</param>
public sealed record EmailButton(string Text, string Url);

/// <summary>An email's two bodies, for the mail client to pick from.</summary>
public sealed record EmailBody(string PlainText, string Html);

/// <summary>
/// The one template every email uses (the owner's review of #362, 2026-12-05): a heading, a few short paragraphs,
/// one button, and a footer. The only place with HTML or styles; every value is HTML-encoded here, so a name with
/// <c>&amp;</c> or <c>&lt;</c> in it reads as written.
/// </summary>
/// <remarks>
/// In plain text each link sits on a line of its own (docs/tone-of-voice.md): mail clients turn it into a link, and
/// the dev log and the tests read the sign-in link from there, the first address in the email. In HTML the button's
/// address is printed beneath it too, for a mail client that shows no button. The footer always links the privacy
/// notice (#51) and, for notifications, where to turn them off.
/// </remarks>
public static class EmailTemplate
{
    /// <summary>Writes both bodies.</summary>
    /// <param name="site">The web app's root: the footer's links are under it.</param>
    /// <param name="heading">The first line, as a heading.</param>
    /// <param name="paragraphs">Short paragraphs of plain text.</param>
    /// <param name="button">The one thing to do, if any.</param>
    /// <param name="canTurnOff">Whether the footer says where to turn these emails off: notifications only.</param>
    public static EmailBody Write(Uri site, string heading, IReadOnlyList<string> paragraphs, EmailButton? button, bool canTurnOff)
    {
        List<(string Text, string Url)> footer = [];
        if (canTurnOff)
        {
            footer.Add(("Turn these emails off on Profiles", new Uri(site, "/profiles").AbsoluteUri));
        }

        footer.Add(("How we use your data", new Uri(site, "/privacy").AbsoluteUri));
        return new EmailBody(PlainText(heading, paragraphs, button, footer), Html(heading, paragraphs, button, footer));
    }

    private static string PlainText(
        string heading, IReadOnlyList<string> paragraphs, EmailButton? button, IReadOnlyList<(string Text, string Url)> footer)
    {
        List<string> blocks = [heading, .. paragraphs];
        if (button is not null)
        {
            blocks.Add($"{button.Text}:\n{button.Url}");
        }

        blocks.AddRange(footer.Select(link => $"{link.Text}:\n{link.Url}"));
        return string.Join("\n\n", blocks) + "\n";
    }

    private static string Html(
        string heading, IReadOnlyList<string> paragraphs, EmailButton? button, IReadOnlyList<(string Text, string Url)> footer)
    {
        static string Encode(string text) => WebUtility.HtmlEncode(text);

        // Styled only where a plain link wouldn't do: the button.
        List<string> lines = ["<!doctype html>", "<html lang=\"en\">", "<body>", $"<h1>{Encode(heading)}</h1>"];
        lines.AddRange(paragraphs.Select(paragraph => $"<p>{Encode(paragraph)}</p>"));
        if (button is not null)
        {
            var url = Encode(button.Url);
            lines.Add($"<p><a href=\"{url}\" style=\"display: inline-block; padding: 12px 20px; border-radius: 8px; background: #166534; color: #ffffff; font-weight: 600; text-decoration: none;\">{Encode(button.Text)}</a></p>");
            lines.Add($"<p>Button not working? Copy this address into your browser:<br><a href=\"{url}\">{url}</a></p>");
        }

        lines.AddRange(footer.Select(link => $"<p><a href=\"{Encode(link.Url)}\">{Encode(link.Text)}</a></p>"));
        lines.AddRange(["</body>", "</html>"]);
        return string.Join("\n", lines) + "\n";
    }
}
