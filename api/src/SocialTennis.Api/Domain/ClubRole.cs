namespace SocialTennis.Api.Domain;

/// <summary>A Club manager holds that one role, which covers the others. An Admin needs none.</summary>
public class ClubRole
{
    public Guid ClubId { get; set; }

    public Club Club { get; set; } = null!;

    public Guid UserId { get; set; }

    public User User { get; set; } = null!;

    public ClubRoleKind Kind { get; set; }

    public DateTimeOffset GrantedAt { get; set; }
}
