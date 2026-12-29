namespace SocialTennis.Api.Domain;

/// <summary>
/// Kept once the round has a score, so a change to the list after it reaches only the rounds still to score. It keeps
/// the Player, or a guest's name, since taking someone off the list deletes their name's id there. A place empty then
/// has no row.
/// </summary>
public class SocialRoundPlace
{
    public Guid SocialId { get; set; }

    public DateOnly Date { get; set; }

    public SocialDraw Draw { get; set; } = null!;

    public int Round { get; set; }

    public int Place { get; set; }

    /// <summary>Null once that name is taken off the list.</summary>
    public Guid? EntryId { get; set; }

    public SocialReply? Entry { get; set; }

    /// <summary>Null for a guest.</summary>
    public Guid? PlayerId { get; set; }

    public Player? Player { get; set; }

    /// <summary>Statistics and rating credit only. Never changes the recorded holder or permission to score.</summary>
    public Guid? CreditedPlayerId { get; set; }

    public Player? CreditedPlayer { get; set; }

    /// <summary>Null for a Player, and once it's forgotten.</summary>
    public string? GuestName { get; set; }
}
