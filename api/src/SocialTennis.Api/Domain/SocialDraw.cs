namespace SocialTennis.Api.Domain;

/// <summary>
/// A week's draw: who plays with and against whom in each round, made by its manager from the week's
/// places. It belongs to the week's row (<see cref="SocialSession"/>) and goes with it.
/// </summary>
/// <remarks>
/// <list type="bullet">
/// <item><b>Its places</b> (<see cref="SocialDrawPlace"/>) are numbered from 1, one for each name it was made from, in
/// list order. Each holds a name on the list, or nobody once someone left, until a manager gives it to someone waiting. Its games
/// (<see cref="SocialGame"/>) name places, not names, so a place handed on is handed on in every round.</item>
/// <item><b>It follows the list</b> (<see cref="Follow"/>): those with a place are the top of the list. Someone leaving
/// leaves theirs empty, and only a manager's move takes a place from one name to another.</item>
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
    /// How many courts the week played on when it was made: those it picked. Its games' court numbers are places in
    /// the week's courts, court 1 the first picked.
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
    /// Who holds each place once the list has changed. A place whose holder left (Out, taken off, gone with their
    /// account) is empty, whoever's waiting: a manager gives it to someone, and nobody who comes later fills it. The
    /// others are held by the top of the list, as many as there are of them, so a name a manager moves up past one with a place takes
    /// that place, the lowest first where several change hands. Everyone else keeps theirs.
    /// </summary>
    /// <param name="holders">Each place's holder now, place 1 first: a name's id on the list, or none.</param>
    /// <param name="ins">The list's Ins, top first.</param>
    public static Guid?[] Follow(IReadOnlyList<Guid?> holders, IReadOnlyList<Guid> ins)
    {
        var here = ins.ToHashSet();
        List<Guid?> staying = [.. holders.Select(holder => holder is { } id && here.Contains(id) ? holder : null)];
        var held = staying.OfType<Guid>().ToHashSet();
        var top = ins.Take(held.Count).ToHashSet();
        // As many come up as go down, since the top is as long as the places held.
        var coming = new Queue<Guid>(ins.Where(id => top.Contains(id) && !held.Contains(id)));
        return [.. staying.Select(holder => holder is { } id && !top.Contains(id) ? coming.Dequeue() : holder)];
    }

    /// <summary>
    /// Whether a draw made now would differ from this one, so its manager should make it again: in its format or
    /// rounds, or in the courts the list's places fill now. Not when it has more places only because names left and too
    /// few are In to fill them all: those show empty instead, for a manager to fill.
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
