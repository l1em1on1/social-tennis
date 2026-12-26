namespace SocialTennis.Api.Domain;

/// <summary>
/// Never deleted, so past weeks still show the courts they were played on: one gone for good has a closure with no last
/// day.
/// </summary>
public class Court
{
    public const int MinNumber = 1;

    public const int MaxNumber = 99;

    public Guid Id { get; set; }

    public Guid ClubId { get; set; }

    public Club Club { get; set; } = null!;

    /// <summary>Its number at the Club, as the gate or the net post says it: unique in the Club.</summary>
    public int Number { get; set; }

    public CourtSurface Surface { get; set; }

    /// <summary>Shown only: nothing checks it against a week's times.</summary>
    public bool Lights { get; set; }

    public List<CourtClosure> Closures { get; set; } = [];
}
