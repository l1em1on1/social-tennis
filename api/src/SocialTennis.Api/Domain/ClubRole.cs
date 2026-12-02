namespace SocialTennis.Api.Domain;

/// <summary>
/// A User's role in one Club (#110; CONTEXT.md, Club manager). One of each kind
/// per Club and User (#15): a League manager can be a Social manager too, while a
/// Club manager holds that one role, which covers both. As many Clubs as they
/// manage. Deleted with either. An Admin needs none: they can act in every Club.
/// </summary>
public class ClubRole
{
    public Guid ClubId { get; set; }

    public Club Club { get; set; } = null!;

    public Guid UserId { get; set; }

    public User User { get; set; } = null!;

    public ClubRoleKind Kind { get; set; }

    public DateTimeOffset GrantedAt { get; set; }
}
