namespace SocialTennis.Api.Domain;

/// <summary>
/// Its games name places, not names, so a place handed on is handed on in every round. It keeps the week's courts,
/// singles, format and rounds it was made with: a change to them leaves it as it is, and it's out of date only when a
/// draw made now would differ (<see cref="OutOfDate"/>).
/// </summary>
public class SocialDraw
{
    public Guid SocialId { get; set; }

    public DateOnly Date { get; set; }

    public SocialSession Session { get; set; } = null!;

    public SocialFormat Format { get; set; }

    /// <summary>Null but for up and down the river.</summary>
    public RiverStart? RiverStart { get; set; }

    /// <summary>The week's rounds when it was made: its length divided by its round. The river draws only round 1.</summary>
    public int Rounds { get; set; }

    /// <summary>Those the week picked. Its games' court numbers are places in the week's courts, from 1.</summary>
    public int Courts { get; set; }

    public SocialSingles Singles { get; set; }

    public int DoublesCourts { get; set; }

    public int SinglesCourts { get; set; }

    /// <summary>The same seed gives the same draw.</summary>
    public int Seed { get; set; }

    public DateTimeOffset MadeAt { get; set; }

    public int Places => (DoublesCourts * 4) + (SinglesCourts * 2);

    /// <summary>Whole rounds only.</summary>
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
    /// The same holders give the same number, so a game added by places from a screen read before they changed can be
    /// refused (ADR-0018's way). FNV-1a over each holder's id, place 1 first, an empty place as no bytes and a
    /// separator. Holders are as SocialDrawing.HolderKey gives them.
    /// </summary>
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
    /// Who holds each place once the list has changed. A place whose holder left is empty, whoever's waiting, until a
    /// manager gives it to someone. The others are held by the top of the list, so a name a manager moves up past one
    /// with a place takes that place, the lowest first where several change hands.
    /// </summary>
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
    /// Not when it has more places only because names left and too few are In to fill them all: those show empty
    /// instead, for a manager to fill.
    /// </summary>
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
