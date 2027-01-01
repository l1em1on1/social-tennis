namespace SocialTennis.Api.Domain;

/// <summary>The names, by index, from the strongest: Rating, then Level, then the place on the list.</summary>
internal sealed class DrawStrength
{
    private readonly int[] position;
    private readonly int[] step;
    private readonly int[] equalFrom;
    private readonly int[] equalTo;

    public DrawStrength(IReadOnlyList<DrawEntrant> entrants)
    {
        var count = entrants.Count;
        (int Rating, int Level) Of(int name) => (entrants[name].Rating, entrants[name].Level ?? 0);
        StrongestFirst = [.. Enumerable.Range(0, count)
            .OrderByDescending(name => entrants[name].Rating)
            .ThenByDescending(name => entrants[name].Level ?? 0)
            .ThenBy(name => name)];
        position = new int[count];
        step = new int[count];
        equalFrom = new int[count];
        equalTo = new int[count];
        for (var (from, rank) = (0, 0); from < count; rank++)
        {
            var to = from;
            while (to + 1 < count && Of(StrongestFirst[to + 1]) == Of(StrongestFirst[from]))
            {
                to++;
            }

            for (var p = from; p <= to; p++)
            {
                var name = StrongestFirst[p];
                position[name] = p;
                step[name] = rank;
                equalFrom[name] = from;
                equalTo[name] = to;
            }

            from = to + 1;
        }
    }

    public IReadOnlyList<int> StrongestFirst { get; }

    public int Position(int name) => position[name];

    /// <summary>0 the strongest: names of the same Rating and Level share one.</summary>
    public int Step(int name) => step[name];

    /// <summary>The first and last <see cref="Position"/> of the names as strong as this one.</summary>
    public (int From, int To) EqualRange(int name) => (equalFrom[name], equalTo[name]);
}
