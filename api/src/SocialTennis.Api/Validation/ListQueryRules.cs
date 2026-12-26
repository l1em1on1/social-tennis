namespace SocialTennis.Api.Validation;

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

    /// <summary>A search longer than MaxLength can't match anything.</summary>
    public static void CheckSearch(this Dictionary<string, string[]> errors, string? q, int maxLength)
    {
        if (q is not null && (q.Length > maxLength || !TextRules.HasNoControlCharacters(q)))
        {
            errors["q"] = [$"Search with up to {maxLength} letters, numbers, spaces and punctuation."];
        }
    }
}
