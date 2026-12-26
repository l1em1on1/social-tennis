namespace SocialTennis.Api.Domain;

/// <summary>
/// A Manager may add one for an email before that person has ever signed in: it's held by that email's User all the
/// same, and only someone who can read that address's mail can sign in as it.
/// </summary>
public class Player
{
    public const int NameMaxLength = 100;

    /// <summary>
    /// A Level's range, 5 the strongest. Each Club gives its own, on the membership
    /// (<see cref="ClubMembership.Level"/>).
    /// </summary>
    public const int MinLevel = 1;

    public const int MaxLevel = 5;

    /// <summary>Players a Manager added count, but a Manager adding one is never refused.</summary>
    public const int MaxPerUser = 10;

    public Guid Id { get; set; }

    public required string Name { get; set; }

    /// <summary>They may leave it for later.</summary>
    public PlayerGender? Gender { get; set; }

    /// <summary>Null once that User is deleted: a "Former player", kept only for the results it played in.</summary>
    public Guid? UserId { get; set; }

    public User? User { get; set; }

    /// <summary>See ADR-0024.</summary>
    public const string FormerPlayerName = "Former player";

    public List<ClubMembership> Memberships { get; set; } = [];

    public DateTimeOffset CreatedAt { get; set; }
}
