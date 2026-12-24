using SocialTennis.Api.Domain;

namespace SocialTennis.Api.UnitTests;

/// <summary>
/// A draw once made: its places follow the list, and it says when a new one would differ. Each name is a letter:
/// "ABCD" is A holding place 1, B place 2, and so on, and "." an empty place.
/// </summary>
public class SocialDrawTests
{
    private static readonly Dictionary<char, Guid> Ids = "ABCDEFGHIJKLMNOP".ToDictionary(c => c, _ => Guid.NewGuid());

    private static Guid?[] Holders(string places) => [.. places.Select(c => c == '.' ? (Guid?)null : Ids[c])];

    private static Guid[] List(string ins) => [.. ins.Select(c => Ids[c])];

    private static string Show(Guid?[] holders) =>
        string.Concat(holders.Select(id => id is { } held ? Ids.Single(i => i.Value == held).Key : '.'));

    [Theory]
    // Nothing changed.
    [InlineData("ABCD", "ABCDE", "ABCD")]
    // C leaves: the place is empty, though E waits, and stays so when F comes.
    [InlineData("ABCD", "ABDE", "AB.D")]
    [InlineData("AB.D", "ABDEF", "AB.D")]
    // Everyone leaves.
    [InlineData("ABCD", "E", "....")]
    // The manager moves E above D: E takes D's place, as a swap with the waiting list does.
    [InlineData("ABCD", "ABCED", "ABCE")]
    // With a place empty, moving E above D still takes D's place, not the empty one.
    [InlineData("A.CD", "ACED", "A.CE")]
    // Two move up past two: the first up takes the lowest place.
    [InlineData("ABCD", "AEFCBD", "AECF")]
    // Moves within the places, or within the waiting list, change nothing.
    [InlineData("ABCD", "DCBAFE", "ABCD")]
    public void Someone_leaving_leaves_their_place_empty_and_only_a_move_on_the_list_hands_one_on(string holders, string ins, string expected)
    {
        Assert.Equal(expected, Show(SocialDraw.Follow(Holders(holders), List(ins))));
    }

    private static SocialDraw Made(int courts, SocialSingles singles, int doubles, int singlesCourts) => new()
    {
        Format = SocialFormat.FullRedraw,
        Rounds = 6,
        Courts = courts,
        Singles = singles,
        DoublesCourts = doubles,
        SinglesCourts = singlesCourts,
    };

    private static WeekSettings Week(SocialSingles singles = SocialSingles.None, SocialFormat format = SocialFormat.FullRedraw, RiverStart? river = null) =>
        new(new TimeOnly(19, 0), new TimeOnly(21, 0), CourtPicks.None, format, river, singles);

    [Fact]
    public void A_draw_is_out_of_date_when_one_made_now_would_differ()
    {
        // Made with 12 on 3 courts.
        var draw = Made(3, SocialSingles.None, 3, 0);

        Assert.False(draw.OutOfDate(Week(), 3, 6, new SocialPlaces(12, 3, 0), 14));
        // Down to 2 courts: 4 of them are out.
        Assert.True(draw.OutOfDate(Week(), 2, 6, new SocialPlaces(8, 2, 0), 14));
        // Up to 4 courts, with 16 in: 4 more are in.
        Assert.True(draw.OutOfDate(Week(), 4, 6, new SocialPlaces(16, 4, 0), 16));
        // Up to 4 courts with only 14 in: a new draw would be the same.
        Assert.False(draw.OutOfDate(Week(), 4, 6, new SocialPlaces(12, 3, 0), 14));
        // Another format, or another number of rounds.
        Assert.True(draw.OutOfDate(Week(format: SocialFormat.NeighbouringCourts), 3, 6, new SocialPlaces(12, 3, 0), 12));
        Assert.True(draw.OutOfDate(Week(), 3, 5, new SocialPlaces(12, 3, 0), 12));
        // Two left over who both ticked singles now have a court.
        Assert.True(draw.OutOfDate(Week(SocialSingles.Allowed), 4, 6, new SocialPlaces(14, 3, 1), 14));
    }

    [Fact]
    public void A_draw_with_an_empty_place_isnt_out_of_date_unless_the_week_changed()
    {
        // Made with 12 on 3 courts; one left with nobody waiting, so 11 would fill only 2 courts now.
        var draw = Made(3, SocialSingles.None, 3, 0);

        Assert.False(draw.OutOfDate(Week(), 3, 6, new SocialPlaces(8, 2, 0), 11));
        // The manager took a court away as well.
        Assert.True(draw.OutOfDate(Week(), 2, 6, new SocialPlaces(8, 2, 0), 11));
    }

    [Fact]
    public void The_places_version_changes_with_any_holder_and_with_a_place_emptied_or_moved()
    {
        var (a, b) = (Guid.NewGuid(), Guid.NewGuid());
        Guid?[] holders = [a, b, null];

        Assert.Equal(SocialDraw.PlacesVersion(holders), SocialDraw.PlacesVersion([a, b, null]));
        Assert.NotEqual(SocialDraw.PlacesVersion(holders), SocialDraw.PlacesVersion([b, a, null]));
        Assert.NotEqual(SocialDraw.PlacesVersion(holders), SocialDraw.PlacesVersion([a, null, b]));
        Assert.NotEqual(SocialDraw.PlacesVersion(holders), SocialDraw.PlacesVersion([a, Guid.NewGuid(), null]));
        Assert.NotEqual(SocialDraw.PlacesVersion(holders), SocialDraw.PlacesVersion([a, b]));
    }
}
