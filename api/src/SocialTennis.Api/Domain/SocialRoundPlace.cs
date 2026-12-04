namespace SocialTennis.Api.Domain;

/// <summary>
/// Who held one place of a week's draw in one round, kept once the round has a score (#16, PR 7): the round was played,
/// so a change to the list after it (someone taken off, someone waiting given their place) leaves it as it was, and
/// reaches only the rounds still to score. A place empty when the round was kept has no row.
/// </summary>
/// <remarks>
/// It keeps the Player, or a guest's name, rather than only the name's id on the list: taking someone off deletes their
/// name there, and they still played the round. A guest's name is forgotten after
/// <see cref="SocialReply.GuestNameMonths"/> months, as on the list (ADR-0024).
/// </remarks>
public class SocialRoundPlace
{
    public Guid SocialId { get; set; }

    public DateOnly Date { get; set; }

    public SocialDraw Draw { get; set; } = null!;

    /// <summary>From 1.</summary>
    public int Round { get; set; }

    /// <summary>The draw's place, from 1.</summary>
    public int Place { get; set; }

    /// <summary>The name on the week's list that held it then; none once that name is taken off.</summary>
    public Guid? EntryId { get; set; }

    public SocialReply? Entry { get; set; }

    /// <summary>The Player who held it; none for a guest.</summary>
    public Guid? PlayerId { get; set; }

    public Player? Player { get; set; }

    /// <summary>A guest's name, until it's forgotten: null for a Player, and for a guest after the months it's kept.</summary>
    public string? GuestName { get; set; }
}
