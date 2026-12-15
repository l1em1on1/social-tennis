using System.Globalization;

namespace SocialTennis.Api.Validation;

/// <summary>A date as a message to the member says it.</summary>
public static class MessageDate
{
    /// <summary>"5 Jul 2026": the month's name in English whatever the server's culture, the app's language.</summary>
    public static string Of(DateOnly date) => date.ToString("d MMM yyyy", CultureInfo.InvariantCulture);
}
