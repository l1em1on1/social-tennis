using SocialTennis.Api.Domain;

namespace SocialTennis.Api.UnitTests;

/// <summary>The names a Social's managers give its courts (#120): court 1's first, an unnamed one empty.</summary>
public class CourtNamesTests
{
    [Fact]
    public void Names_are_trimmed_a_missing_one_is_unnamed_and_the_unnamed_at_the_end_are_dropped()
    {
        var names = CourtNames.Of([" Astro 3 ", null, "  ", "Clubhouse", "", null]);

        Assert.Equal(["Astro 3", "", "", "Clubhouse"], names.Names);
        Assert.Same(CourtNames.None, CourtNames.Of(["", " ", null]));
        Assert.Same(CourtNames.None, CourtNames.Of(null));
    }

    [Fact]
    public void A_court_has_its_name_by_number_or_none()
    {
        var names = CourtNames.Of(["Astro 3", "", "Clubhouse"]);

        Assert.Equal(["Astro 3", null, "Clubhouse", null], Enumerable.Range(1, 4).Select(names.Of));
        Assert.Null(names.Of(0));
    }

    [Fact]
    public void Two_are_equal_when_they_name_the_same_courts_the_same()
    {
        Assert.Equal(CourtNames.Of(["Astro 3", "Astro 4"]), CourtNames.Of([" Astro 3", "Astro 4", ""]));
        Assert.Equal(CourtNames.Of(["Astro 3", "Astro 4"]).GetHashCode(), CourtNames.Of(["Astro 3", "Astro 4 "]).GetHashCode());
        Assert.NotEqual(CourtNames.Of(["Astro 3", "Astro 4"]), CourtNames.Of(["Astro 4", "Astro 3"]));
        Assert.NotEqual(CourtNames.Of(["Astro 3"]), CourtNames.None);
    }

    [Fact]
    public void A_week_of_fewer_courts_compares_only_the_names_it_shows()
    {
        var usual = CourtNames.Of(["Astro 3", "Astro 4", "Clubhouse"]);

        Assert.True(CourtNames.Of(["Astro 3"]).SameFor(usual, 1));
        Assert.False(CourtNames.Of(["Astro 3"]).SameFor(usual, 2));
        Assert.False(CourtNames.Of(["Court 5"]).SameFor(usual, 1));
        Assert.True(CourtNames.None.SameFor(CourtNames.None, 3));
    }
}
