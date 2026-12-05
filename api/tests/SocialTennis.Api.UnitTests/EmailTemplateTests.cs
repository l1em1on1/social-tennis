using SocialTennis.Api.Email;

namespace SocialTennis.Api.UnitTests;

/// <summary>The one email template (the owner's review of #362): every email's plain text and HTML.</summary>
public class EmailTemplateTests
{
    private static readonly Uri Site = new("https://app.example.test/");

    [Fact]
    public void Plain_text_has_the_heading_the_paragraphs_and_each_link_on_a_line_of_its_own()
    {
        var body = EmailTemplate.Write(
            Site,
            "Your game's on: Sat 12 Dec, 18:30",
            ["Ann set the date for your game.", "Ann & Bob v Cat & Dan"],
            new EmailButton("See the game", "https://app.example.test/games/42"),
            canTurnOff: true);

        Assert.Equal(
            """
            Your game's on: Sat 12 Dec, 18:30

            Ann set the date for your game.

            Ann & Bob v Cat & Dan

            See the game:
            https://app.example.test/games/42

            Turn these emails off on Profiles:
            https://app.example.test/profiles

            How we use your data:
            https://app.example.test/privacy

            """,
            body.PlainText.ReplaceLineEndings("\n"));
    }

    [Fact]
    public void The_buttons_address_is_the_first_in_plain_text_as_given_so_a_sign_in_link_is_found_and_kept_whole()
    {
        // Escapes a Uri would undo: the template takes the address as a string and prints it as it came.
        const string link = "https://app.example.test/auth/verify?token=a%2Bb%2Fc&next=%2Fgames";

        var body = EmailTemplate.Write(Site, "Here's your sign-in link", ["It works once."], new EmailButton("Sign in", link), canTurnOff: false);

        var lines = body.PlainText.ReplaceLineEndings("\n").Split('\n');
        Assert.Equal(link, lines.First(line => line.StartsWith("http", StringComparison.Ordinal)));
        Assert.Contains($"href=\"{link.Replace("&", "&amp;", StringComparison.Ordinal)}\"", body.Html, StringComparison.Ordinal);
    }

    [Fact]
    public void Every_value_is_encoded_in_html_and_left_as_written_in_plain_text()
    {
        var body = EmailTemplate.Write(
            Site,
            "<b>Zoe & \"Co\"</b>",
            ["Ann <script>alert(1)</script> & Bob's"],
            new EmailButton("See <it>", "https://app.example.test/games/1?a=1&b=\"2\""),
            canTurnOff: false);

        Assert.Contains("<h1>&lt;b&gt;Zoe &amp; &quot;Co&quot;&lt;/b&gt;</h1>", body.Html, StringComparison.Ordinal);
        Assert.Contains("<p>Ann &lt;script&gt;alert(1)&lt;/script&gt; &amp; Bob&#39;s</p>", body.Html, StringComparison.Ordinal);
        Assert.Contains("href=\"https://app.example.test/games/1?a=1&amp;b=&quot;2&quot;\"", body.Html, StringComparison.Ordinal);
        Assert.Contains(">See &lt;it&gt;</a>", body.Html, StringComparison.Ordinal);
        Assert.DoesNotContain("<script>", body.Html, StringComparison.Ordinal);
        Assert.StartsWith("<b>Zoe & \"Co\"</b>\n", body.PlainText.ReplaceLineEndings("\n"), StringComparison.Ordinal);
        Assert.Contains("Ann <script>alert(1)</script> & Bob's", body.PlainText, StringComparison.Ordinal);
    }

    [Fact]
    public void The_footer_links_the_privacy_notice_always_and_where_to_turn_emails_off_only_when_asked()
    {
        var notification = EmailTemplate.Write(Site, "Heading", [], null, canTurnOff: true);
        var signIn = EmailTemplate.Write(Site, "Heading", [], null, canTurnOff: false);

        foreach (var body in new[] { notification, signIn })
        {
            Assert.Contains("How we use your data:\nhttps://app.example.test/privacy\n", body.PlainText.ReplaceLineEndings("\n"), StringComparison.Ordinal);
            Assert.Contains("<a href=\"https://app.example.test/privacy\">How we use your data</a>", body.Html, StringComparison.Ordinal);
        }

        Assert.Contains("Turn these emails off on Profiles:\nhttps://app.example.test/profiles\n", notification.PlainText.ReplaceLineEndings("\n"), StringComparison.Ordinal);
        Assert.Contains("<a href=\"https://app.example.test/profiles\">Turn these emails off on Profiles</a>", notification.Html, StringComparison.Ordinal);
        Assert.DoesNotContain("/profiles", signIn.PlainText, StringComparison.Ordinal);
        Assert.DoesNotContain("/profiles", signIn.Html, StringComparison.Ordinal);
    }

    [Fact]
    public void A_button_is_printed_with_its_address_beneath_for_a_client_that_shows_no_button_and_none_without_one()
    {
        var with = EmailTemplate.Write(Site, "Heading", ["A line."], new EmailButton("Sign in", "https://app.example.test/x"), canTurnOff: false);
        var without = EmailTemplate.Write(Site, "Heading", ["A line."], null, canTurnOff: false);

        Assert.Contains(
            "Button not working? Copy this address into your browser:<br><a href=\"https://app.example.test/x\">https://app.example.test/x</a>",
            with.Html,
            StringComparison.Ordinal);
        Assert.DoesNotContain("Button not working?", without.Html, StringComparison.Ordinal);
        Assert.DoesNotContain("background: #166534", without.Html, StringComparison.Ordinal);
        Assert.Equal("Heading\n\nA line.\n\nHow we use your data:\nhttps://app.example.test/privacy\n", without.PlainText.ReplaceLineEndings("\n"));
    }
}
