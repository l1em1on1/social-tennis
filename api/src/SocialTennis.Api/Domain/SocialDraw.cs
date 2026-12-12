namespace SocialTennis.Api.Domain;

/// <summary>
/// A week's draw (ADR-0038): who plays with and against whom in each round, made by its manager from the week's
/// places. It belongs to the week's row (<see cref="SocialSession"/>) and goes with it.
/// </summary>
/// <remarks>
/// <list type="bullet">
/// <item><b>Its places</b> (<see cref="SocialDrawPlace"/>) are numbered from 1, one for each name it was made from, in
/// list order. Each holds a name on the list, or nobody once someone left with nobody waiting to take it. Its games
/// (<see cref="SocialGame"/>) name places, not names, so a place handed on is handed on in every round.</item>
/// <item><b>It follows the list</b> (<see cref="Follow"/>): its places are held by the top of the list, as many as it has.
/// Someone leaving hands theirs to the next one waiting.</item>
/// <item><b>It keeps what it was made with</b>: the week's courts, singles, format and rounds then. A change to them
/// leaves it as it is; it's out of date only when a draw made now would differ (<see cref="OutOfDate"/>).</item>
/// </list>
/// </remarks>
public class SocialDraw
{
    public Guid SocialId { get; set; }

    public DateOnly Date { get; set; }

    public SocialSession Session { get; set; } = null!;

    public SocialFormat Format { get; set; }

    /// <summary>How round 1 was drawn, for up and down the river; null for the other formats.</summary>
    public RiverStart? RiverStart { get; set; }

    /// <summary>The week's rounds when it was made: its length divided by its round. The river draws only round 1.</summary>
    public int Rounds { get; set; }

    /// <summary>
    /// How many courts the week played on when it was made: those picked, less any disabled. Its games' court
    /// numbers are places in the week's courts, court 1 the first picked.
    /// </summary>
    public int Courts { get; set; }

    /// <summary>The week's singles when it was made.</summary>
    public SocialSingles Singles { get; set; }

    /// <summary>The courts of four its places filled.</summary>
    public int DoublesCourts { get; set; }

    /// <summary>The courts of two its places filled.</summary>
    public int SinglesCourts { get; set; }

    /// <summary>What a river drawn at random was shuffled with (<see cref="SeedOf"/>): the same seed gives the same draw.</summary>
    public int Seed { get; set; }

    public DateTimeOffset MadeAt { get; set; }

    /// <summary>How many places it has: four a doubles court, two a singles court.</summary>
    public int Places => (DoublesCourts * 4) + (SinglesCourts * 2);

    /// <summary>A week's rounds: its length divided by its round, whole rounds only.</summary>
    public static int RoundsOf(TimeOnly start, TimeOnly end, int roundMinutes) => (int)(end - start).TotalMinutes / roundMinutes;

    /// <summary>
    /// The seed for a week's random draw, from the Social and the date alone (FNV-1a over their bytes), so the same week
    /// always gets the same one: no clock, no process's hash, nothing that changes between runs.
    /// </summary>
    public static int SeedOf(Guid socialId, DateOnly date)
    {
        const uint offset = 2_166_136_261;
        const uint prime = 16_777_619;
        var hash = offset;
        foreach (var b in socialId.ToByteArray().Concat(BitConverter.GetBytes(date.DayNumber)))
        {
            hash = (hash ^ b) * prime;
        }

        return (int)(hash & int.MaxValue);
    }

    /// <summary>
    /// A version of who holds each place in a round: the draw's holders now, or a round's kept ones once it
    /// has a score. The same holders give the same number, so a game added by places from a screen read before they
    /// changed can be refused (ADR-0018's way), rather than saved under whoever holds the places since. FNV-1a over each
    /// holder's id, place 1 first, an empty place as no bytes and a separator.
    /// </summary>
    /// <param name="holders">
    /// Each place's holder, place 1 first, as <c>SocialDrawing.HolderKey</c> gives it (a Player, or a guest's name's id
    /// on the list), or none for an empty place.
    /// </param>
    public static int PlacesVersion(IEnumerable<Guid?> holders)
    {
        const uint offset = 2_166_136_261;
        const uint prime = 16_777_619;
        var hash = offset;
        foreach (var holder in holders)
        {
            foreach (var b in holder?.ToByteArray() ?? [])
            {
                hash = (hash ^ b) * prime;
            }

            hash = (hash ^ 0xFF) * prime;
        }

        return (int)(hash & int.MaxValue);
    }

    /// <summary>
    /// Who holds each place once the list has changed: the top of the list, as many as there are places. Those still
    /// there keep theirs. A place whose holder left (Out, taken off, gone with their account, or moved below the
    /// places) goes to the next one up from those waiting, in list order, the lowest place first. With nobody to take
    /// it, it's empty; someone who comes later fills it.
    /// </summary>
    /// <param name="holders">Each place's holder now, place 1 first: a name's id on the list, or none.</param>
    /// <param name="ins">The list's Ins, top first.</param>
    public static Guid?[] Follow(IReadOnlyList<Guid?> holders, IReadOnlyList<Guid> ins)
    {
        var top = ins.Take(holders.Count).ToList();
        var placed = top.ToHashSet();
        var next = new Guid?[holders.Count];
        var held = new HashSet<Guid>();
        for (var i = 0; i < holders.Count; i++)
        {
            if (holders[i] is { } holder && placed.Contains(holder) && held.Add(holder))
            {
                next[i] = holder;
            }
        }

        var coming = new Queue<Guid>(top.Where(id => !held.Contains(id)));
        for (var i = 0; i < next.Length && coming.Count > 0; i++)
        {
            next[i] ??= coming.Dequeue();
        }

        return next;
    }

    /// <summary>
    /// Whether a draw made now would differ from this one, so its manager should make it again: in its format or
    /// rounds, or in the courts the list's places fill now. Not when it has more places only because names left with
    /// nobody waiting to take their places: those show empty instead, for someone new to fill.
    /// </summary>
    /// <param name="week">The week's settings now.</param>
    /// <param name="courts">How many courts the week plays on now.</param>
    /// <param name="rounds">The week's rounds now.</param>
    /// <param name="places">The list's places now, as a draw made now would have them.</param>
    /// <param name="ins">How many are In now.</param>
    public bool OutOfDate(WeekSettings week, int courts, int rounds, SocialPlaces places, int ins)
    {
        if ((week.Format, week.RiverStart, rounds) != (Format, RiverStart, Rounds))
        {
            return true;
        }

        var fewerOnlyBecauseNamesLeft = (courts, week.Singles) == (Courts, Singles) && ins < Places;
        return (places.DoublesCourts, places.SinglesCourts) != (DoublesCourts, SinglesCourts) && !fewerOnlyBecauseNamesLeft;
    }
}
