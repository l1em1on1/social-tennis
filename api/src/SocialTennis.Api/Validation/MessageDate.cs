using System.Globalization;

namespace SocialTennis.Api.Validation;

public static class MessageDate
{
    /// <summary>The month's name in English whatever the server's culture: the app's language.</summary>
    public static string Of(DateOnly date) => date.ToString("d MMM yyyy", CultureInfo.InvariantCulture);
}
