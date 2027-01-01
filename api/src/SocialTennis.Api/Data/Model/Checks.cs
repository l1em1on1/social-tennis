using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Data.Model;

public static class Checks
{
    /// <summary>A time window: any time (no ends), or both ends, the second after the first. Quoted: both names are SQL keywords.</summary>
    public const string Window = """("From" IS NULL AND "To" IS NULL) OR ("From" IS NOT NULL AND "To" IS NOT NULL AND "From" < "To")""";

    public const string LevelRange = """("MinLevel" IS NULL) = ("MaxLevel" IS NULL) AND ("MinLevel" IS NULL OR "MinLevel" <= "MaxLevel")""";

    public static string Level(string column) =>
        $"""
        "{column}" IS NULL OR "{column}" BETWEEN {Player.MinLevel} AND {Player.MaxLevel}
        """;

    /// <summary>A Game has two Sides, 1 and 2: the code works out the other as 3 less this one.</summary>
    public static string Side(string column) =>
        $"""
        "{column}" IN (1, 2)
        """;
}
