namespace SocialTennis.Api.Words;

/// <summary>An email's own words: the footer every one has, and the sign-in email. A notification's are its kind's.</summary>
public static class EmailWords
{
    public const string TurnOff = "Turn these emails off on Profiles";

    public const string Privacy = "How we use your data";

    public const string SignInSubject = "Your sign-in link for Hits & Giggles";

    public const string SignInHeading = "Here's your sign-in link";

    public const string SignInButton = "Sign in";

    /// <summary>Who it's from and why they got it come first, for them and for a spam filter.</summary>
    public static IReadOnlyList<string> SignIn(string code) =>
    [
        "Hits & Giggles is the app for tennis club leagues and socials. You're getting this email because someone asked to sign in with your address.",
        "If that was you, tap Sign in below. The link works once, and only for a few minutes.",
        "Or type this code into the page where you asked for this email:",
        code,
        "Keep the code to yourself: we'll never ask you for it. Didn't ask for this email? You can ignore it.",
    ];
}
