namespace SocialTennis.Api.Domain;

/// <summary>
/// The web app mirrors <see cref="ProposeDivisions"/> for the Start screen: change one, change the other.
/// </summary>
public static class Ladder
{
    /// <summary>
    /// As many Divisions as the count rounds to, at least one and none under 2, split as evenly as possible, with the
    /// bigger ones at the bottom: with size 4, 6 is 3 and 3, 9 is 4 and 5, 10 is 3, 3 and 4.
    /// </summary>
    public static IReadOnlyList<int> ProposeDivisions(int count, int size)
    {
        ArgumentOutOfRangeException.ThrowIfLessThan(count, 2);
        ArgumentOutOfRangeException.ThrowIfLessThan(size, League.MinDivisionSize);
        var divisions = Math.Clamp((count + (size / 2)) / size, 1, count / 2);
        var smaller = count / divisions;
        var bigger = count % divisions;
        return [.. Enumerable.Range(0, divisions).Select(index => smaller + (index >= divisions - bigger ? 1 : 0))];
    }

    /// <summary>
    /// As many Divisions of 4 as fit. There is no Bye, so the rest must be left out, or more Players found.
    /// </summary>
    public static IReadOnlyList<int> ProposeFoursomes(int count) =>
        [.. Enumerable.Repeat(League.FoursomesDivisionSize, count / League.FoursomesDivisionSize)];

    /// <summary>
    /// Indexes into a Division's 4 places: each Player partners each of the others once and plays against each twice.
    /// Side 1 is the pair with the first place.
    /// </summary>
    public static IReadOnlyList<(int[] First, int[] Second)> FoursomesRotation { get; } =
    [
        ([0, 1], [2, 3]),
        ([0, 2], [1, 3]),
        ([0, 3], [1, 2]),
    ];

    /// <summary>Indexes into the Division from its top, the higher place first.</summary>
    public static IEnumerable<(int First, int Second)> RoundRobin(int size)
    {
        for (var first = 0; first < size; first++)
        {
            for (var second = first + 1; second < size; second++)
            {
                yield return (first, second);
            }
        }
    }
}
