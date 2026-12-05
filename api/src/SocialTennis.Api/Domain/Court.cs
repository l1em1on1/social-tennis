namespace SocialTennis.Api.Domain;

/// <summary>
/// One of a Club's courts (CONTEXT.md, Court; #352): its number, surface and lights, shown as "Court 6 · Astro · Lights".
/// The Club's Managers list them, and its Socials pick theirs from them (<see cref="Social.CourtIds"/>). League Games
/// don't: their court stays a note the Players may set (ADR-0006).
/// </summary>
/// <remarks>
/// A court is never deleted, so past weeks still show the courts they were played on: one gone for good stays disabled.
/// While it's disabled, weeks still to start play without it, and a week under way or played keeps it (<see cref="SocialWeeks"/>).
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

    /// <summary>Whether it has lights installed. Shown only: nothing checks it against a week's times (the owner, 2026-12-04).</summary>
    public bool Lights { get; set; }

    /// <summary>
    /// When a Manager disabled it, while it can't be played on (works, repairs); none while it can. A week that starts
    /// after this plays without it; one that had started by then keeps it.
    /// </summary>
    public DateTimeOffset? DisabledAt { get; set; }
}
