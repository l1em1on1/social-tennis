namespace SocialTennis.Api.Domain;

/// <summary>
/// One of a Club's courts (CONTEXT.md, Court): its number, surface and lights, shown as "Court 6 · Astro · Lights".
/// The Club's Managers list them, and its Socials pick theirs from them (<see cref="Social.CourtIds"/>). League Games
/// don't: their court stays a note the Players may set (CONTEXT.md, Game).
/// </summary>
/// <remarks>
/// A court is never deleted, so past weeks still show the courts they were played on: one gone for good has a closure
/// with no last day. Its closures are its managers' heads-up, and change no week (<see cref="CourtClosure"/>).
/// </remarks>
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

    /// <summary>Whether it has lights installed. Shown only: nothing checks it against a week's times.</summary>
    public bool Lights { get; set; }

    /// <summary>The times it's closed, in no order: gone with it.</summary>
    public List<CourtClosure> Closures { get; set; } = [];
}
