namespace SocialTennis.Api.Data;

/// <summary>
/// A search as a LIKE pattern, whose own % and _ match themselves
/// (Npgsql's ILike with an escape character, <see cref="Escape"/>).
/// </summary>
public static class LikePattern
{
    public const string Escape = "\\";

    public static string Containing(string search) => "%" + Exactly(search) + "%";

    public static string Exactly(string search) =>
        search.Replace(Escape, Escape + Escape).Replace("%", Escape + "%").Replace("_", Escape + "_");
}
