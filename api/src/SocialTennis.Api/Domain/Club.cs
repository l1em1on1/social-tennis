namespace SocialTennis.Api.Domain;

public class Club
{
    public const int NameMaxLength = 200;

    /// <summary>The first Club's zone, and every Club's until a Club can set its own.</summary>
    public const string DefaultTimeZone = "Europe/London";

    /// <summary>A join code's length: 16 random bytes in base64url, without padding.</summary>
    public const int JoinCodeLength = 22;

    public Guid Id { get; set; }

    public required string Name { get; set; }

    /// <summary>IANA. The Club's dates are calendar dates there (ADR-0016).</summary>
    public string TimeZone { get; set; } = DefaultTimeZone;

    /// <summary>Null while a Manager has the link off.</summary>
    public string? JoinCode { get; set; }

    /// <summary>
    /// Off until its managers trust it: its draws and proposed ladders go by each member's Level till then.
    /// </summary>
    public bool UsesWorkedOutRating { get; set; }

    /// <summary>Whether a new Challenge can be one that counts toward Ratings. Those made while it was on still do.</summary>
    public bool LetsChallengesCount { get; set; }
}
