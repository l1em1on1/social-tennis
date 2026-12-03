namespace SocialTennis.Api.Domain;

/// <summary>
/// One place in a week's draw (#16): its number, the same in every round, and the name on the list that holds it. A
/// place is numbered from the top of the list the draw was made from, so place 1 was the first on it. Empty once its
/// holder left with nobody waiting to take it: deleting the holder's name empties it in the database.
/// </summary>
public class SocialDrawPlace
{
    public Guid SocialId { get; set; }

    public DateOnly Date { get; set; }

    public SocialDraw Draw { get; set; } = null!;

    /// <summary>From 1.</summary>
    public int Place { get; set; }

    /// <summary>The name that holds it: its id on the week's list (<see cref="SocialReply"/>); none when it's empty.</summary>
    public Guid? EntryId { get; set; }

    public SocialReply? Entry { get; set; }
}
