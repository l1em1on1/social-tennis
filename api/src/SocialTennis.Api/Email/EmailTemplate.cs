using System.Net;
using SocialTennis.Api.Words;

namespace SocialTennis.Api.Email;

/// <summary>Url is as it's sent, escaped (<see cref="Uri.AbsoluteUri"/>), never unescaped by ToString.</summary>
public sealed record EmailButton(string Text, string Url);

public sealed record EmailBody(string PlainText, string Html);

/// <summary>
/// The only place with HTML or styles: every value is HTML-encoded here.
/// In plain text each link sits on a line of its own (docs/tone-of-voice.md): the dev log and the tests read the
/// sign-in link from there, the first address in the email. In HTML the address is the button's alone: a long one with
/// a token, printed out, is what a phishing email looks like to a spam filter.
/// </summary>
public static class EmailTemplate
{
    /// <summary>CanTurnOff is for notifications only: the footer says where.</summary>
    public static EmailBody Write(Uri site, string heading, IReadOnlyList<string> paragraphs, EmailButton? button, bool canTurnOff)
    {
        List<(string Text, string Url)> footer = [];
        if (canTurnOff)
        {
            footer.Add((EmailWords.TurnOff, new Uri(site, "/profiles").AbsoluteUri));
        }

        footer.Add((EmailWords.Privacy, new Uri(site, "/privacy").AbsoluteUri));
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
        }

        lines.AddRange(footer.Select(link => $"<p><a href=\"{Encode(link.Url)}\">{Encode(link.Text)}</a></p>"));
        lines.AddRange(["</body>", "</html>"]);
        return string.Join("\n", lines) + "\n";
    }
}
