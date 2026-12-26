namespace SocialTennis.Api.Domain;

/// <summary>The same in every round. Numbered from the top of the list the draw was made from.</summary>
public class SocialDrawPlace
{
    public Guid SocialId { get; set; }

    public DateOnly Date { get; set; }

    public SocialDraw Draw { get; set; } = null!;

    public int Place { get; set; }

    /// <summary>Null when it's empty: deleting the holder's name empties it in the database.</summary>
    public Guid? EntryId { get; set; }

    public SocialReply? Entry { get; set; }
}
