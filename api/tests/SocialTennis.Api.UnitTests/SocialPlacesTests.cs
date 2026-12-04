using SocialTennis.Api.Domain;

namespace SocialTennis.Api.UnitTests;

/// <summary>
/// Places cut from the top of a week's list (#15, #16 "Numbers", ADR-0038): doubles courts first, two a court for
/// singles only, and where singles are allowed, a singles court for two left over when at least two of the Ins ticked
/// it, anywhere on the list (the owner, 2026-12-03, #120).
/// </summary>
public class SocialPlacesTests
{
    /// <param name="list">The Ins, top first: "s" ticked "Happy to play singles", "d" didn't.</param>
    [Theory]
    // Doubles only: four a court; one, two or three over wait, and so does everyone past the courts.
    [InlineData(SocialSingles.None, 3, "", 0, 0, 0)]
    [InlineData(SocialSingles.None, 3, "ddd", 0, 0, 0)]
    [InlineData(SocialSingles.None, 3, "dddd", 4, 1, 0)]
    [InlineData(SocialSingles.None, 3, "ddddss", 4, 1, 0)]
    [InlineData(SocialSingles.None, 3, "ddddddddddd", 8, 2, 0)]
    [InlineData(SocialSingles.None, 3, "dddddddddddd", 12, 3, 0)]
    [InlineData(SocialSingles.None, 3, "ddddddddddddss", 12, 3, 0)]
    // Singles allowed: exactly two over, with a court free, and at least two ticks anywhere on the list.
    [InlineData(SocialSingles.Allowed, 3, "ss", 2, 0, 1)]
    [InlineData(SocialSingles.Allowed, 3, "sd", 0, 0, 0)]
    [InlineData(SocialSingles.Allowed, 3, "ddddss", 6, 1, 1)]
    [InlineData(SocialSingles.Allowed, 3, "ssssds", 6, 1, 1)]
    [InlineData(SocialSingles.Allowed, 3, "ssdddd", 6, 1, 1)]
    [InlineData(SocialSingles.Allowed, 3, "dsddsd", 6, 1, 1)]
    [InlineData(SocialSingles.Allowed, 3, "sddddd", 4, 1, 0)]
    [InlineData(SocialSingles.Allowed, 3, "ddddsd", 4, 1, 0)]
    [InlineData(SocialSingles.Allowed, 3, "dddddd", 4, 1, 0)]
    [InlineData(SocialSingles.Allowed, 3, "ddddsss", 4, 1, 0)]
    [InlineData(SocialSingles.Allowed, 3, "ddddddddss", 10, 2, 1)]
    [InlineData(SocialSingles.Allowed, 3, "sdsddddddd", 10, 2, 1)]
    // No court free: every court has four.
    [InlineData(SocialSingles.Allowed, 3, "ssssssssssssss", 12, 3, 0)]
    [InlineData(SocialSingles.Allowed, 1, "ssssss", 4, 1, 0)]
    // Singles only: two a court; one over waits.
    [InlineData(SocialSingles.Only, 3, "d", 0, 0, 0)]
    [InlineData(SocialSingles.Only, 3, "ddddd", 4, 0, 2)]
    [InlineData(SocialSingles.Only, 3, "dddddd", 6, 0, 3)]
    [InlineData(SocialSingles.Only, 3, "ddddddd", 6, 0, 3)]
    public void Places_come_from_the_courts_and_the_top_of_the_list(
        SocialSingles singles, int courts, string list, int playing, int doublesCourts, int singlesCourts)
    {
        var places = SocialPlaces.Of(singles, courts, [.. list.Select(c => c == 's')]);

        Assert.Equal(new SocialPlaces(playing, doublesCourts, singlesCourts), places);
    }
}
