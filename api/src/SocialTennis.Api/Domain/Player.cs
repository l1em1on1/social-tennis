namespace SocialTennis.Api.Domain;

/// <summary>
/// A tennis profile held by a User (see CONTEXT.md). A User may hold several —
/// a parent and their children — and switches between them.
/// </summary>
/// <remarks>
/// A Manager may add a Player for an email before that person has ever signed
/// in. It is held by the User for that email all the same: a User row exists
/// for any address a sign-in link was asked for or a Player was added for, and
/// only someone who can read that address's mail can sign in as it.
/// </remarks>
public class Player
{
    public const int NameMaxLength = 100;

    /// <summary>
    /// A Level's range, 5 the strongest. Level isn't the Player's: each Club gives its own, on the membership
    /// (<see cref="ClubMembership.Level"/>).
    /// </summary>
    public const int MinLevel = 1;

    public const int MaxLevel = 5;

    /// <summary>
    /// How many Players a login may hold before it can't add another itself
    /// (CreatePlayer). Players a Manager added count; a Manager adding
    /// one is never refused.
    /// </summary>
    public const int MaxPerUser = 10;

    public Guid Id { get; set; }

    public required string Name { get; set; }

    /// <summary>They may leave it for later, so it can be unset.</summary>
    public PlayerGender? Gender { get; set; }

    /// <summary>
    /// The User holding this Player; none once that User is deleted:
    /// the Player is then a "Former player", held by nobody, kept only for the
    /// results it played in.
    /// </summary>
    public Guid? UserId { get; set; }

    public User? User { get; set; }

    /// <summary>What a deleted User's Players are called (ADR-0024).</summary>
    public const string FormerPlayerName = "Former player";

    public List<ClubMembership> Memberships { get; set; } = [];

    public DateTimeOffset CreatedAt { get; set; }
}
