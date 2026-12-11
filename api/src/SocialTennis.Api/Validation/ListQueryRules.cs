namespace SocialTennis.Api.Validation;

/// <summary>What a list's query may ask for (ADR-0012). Each check adds what's wrong to the errors, by parameter.</summary>
public static class ListQueryRules
{
    public static void CheckPage(this Dictionary<string, string[]> errors, int offset, int limit, int maxLimit)
    {
        if (offset < 0)
        {
            errors["offset"] = ["The offset can't be negative."];
        }
        if (limit < 1 || limit > maxLimit)
        {
            errors["limit"] = [$"The limit is from 1 to {maxLimit}."];
        }
    }

    /// <param name="maxLength">The longest text searched: a search longer than that can't match anything.</param>
    public static void CheckSearch(this Dictionary<string, string[]> errors, string? q, int maxLength)
    {
        if (q is not null && (q.Length > maxLength || !TextRules.HasNoControlCharacters(q)))
        {
            errors["q"] = [$"Search with up to {maxLength} letters, numbers, spaces and punctuation."];
        }
    }
}
