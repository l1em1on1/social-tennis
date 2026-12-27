namespace SocialTennis.Api.Domain;

/// <summary>Details its members contact them by. A coach needs no login.</summary>
public class Coach
{
    public const int NameMaxLength = 100;

    public const int AboutMaxLength = 500;

    public Guid Id { get; set; }

    public Guid ClubId { get; set; }

    public Club Club { get; set; } = null!;

    public required string Name { get; set; }

    public required string Email { get; set; }

    public string? About { get; set; }
}
