using System.Net.Http.Json;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// Level per Club (ADR-0038's amendment): each Club gives a Player its own Level, and a Social reads the one in
/// its own Club, for its limits, its list and its draw.
/// </summary>
public partial class SocialsTests
{
    /// <summary>
    /// A in two Clubs: <paramref name="home"/>'s manager gives A <paramref name="homeLevel"/>, and a second Club gives
    /// A <paramref name="awayLevel"/>. Returns A and the second Club with its manager.
    /// </summary>
    private async Task<(Person A, Guid AwayId, HttpClient AwayManager)> InTwoClubsAsync(
        HttpClient homeManager, Guid home, string name, int homeLevel, int awayLevel)
    {
        var a = await MemberAsync(homeManager, home, name, level: homeLevel);
        var (away, awayManager) = await ClubAsync();
        (await factory.AskToJoinAsync(a.Client, away, a.PlayerId)).EnsureSuccessStatusCode();
        (await awayManager.PutAsync($"/clubs/{away}/members/{a.PlayerId}/approval", null)).EnsureSuccessStatusCode();
        (await awayManager.PutAsJsonAsync($"/clubs/{away}/members/{a.PlayerId}/level", new { level = awayLevel }))
            .EnsureSuccessStatusCode();
        return (a, away, awayManager);
    }

    [Fact]
    public async Task A_Level_range_admits_or_turns_away_by_the_Level_in_the_Socials_own_Club()
    {
        var (riverside, riversideManager) = await ClubAsync();
        // Alex is a 4 at Riverside and a 2 at the other Club.
        var (alex, hillside, hillsideManager) = await InTwoClubsAsync(riversideManager, riverside, "Alex", homeLevel: 4, awayLevel: 2);
        var range = With(Settings("Levels 3 to 5"), ("minLevel", 3), ("maxLevel", 5));
        var atRiverside = await CreatedAsync(riversideManager, riverside, range);
        var atHillside = await CreatedAsync(hillsideManager, hillside, range);

        Assert.Null((await YourAsync(alex, atRiverside.Id, Today)).KeptOutBy);
        Assert.Equal(SocialLimit.Levels, (await YourAsync(alex, atHillside.Id, Today)).KeptOutBy);
        await RepliedAsync(alex, atRiverside.Id, Today, "In");
        await AssertRefusedAsync(await ReplyAsync(alex, atHillside.Id, Today, "In"), "outside-levels");

        // Each Club's list shows its own Level for Alex: Hillside's manager adds Alex past the limit.
        (await AddPlayerAsync(hillsideManager, atHillside.Id, Today, alex.PlayerId)).EnsureSuccessStatusCode();
        Assert.Equal(4, Assert.Single(await InsAsync(riversideManager, atRiverside.Id, Today)).Details!.Level);
        Assert.Equal(2, Assert.Single(await InsAsync(hillsideManager, atHillside.Id, Today)).Details!.Level);
    }

    [Fact]
    public async Task The_draw_orders_by_the_Level_in_the_Socials_own_Club()
    {
        var (clubId, manager) = await ClubAsync();
        // Going by Level, each counts at its Level's start, so the Levels are the order. A is the strongest here, a 5, and the weakest elsewhere, a 1.
        var (a, _, _) = await InTwoClubsAsync(manager, clubId, "A", homeLevel: 5, awayLevel: 1);
        var b = await MemberAsync(manager, clubId, "B", level: 4);
        var c = await MemberAsync(manager, clubId, "C", level: 3);
        var d = await MemberAsync(manager, clubId, "D", level: 2);
        var created = await CreatedAsync(manager, clubId);
        // In the other order, so the list alone would put A last.
        foreach (var person in new[] { d, c, b, a })
        {
            await RepliedAsync(person, created.Id, Today, "In");
        }

        await MadeDrawAsync(manager, created.Id, Today);

        // Round 1 by level: the best and the weakest against the two in the middle. Read as a 1, A would partner B.
        Assert.Equal("AD-BC", (await RoundsAsync(manager, created.Id, Today))[0]);
    }

    [Fact]
    public async Task A_Player_who_left_the_Club_stays_on_the_list_with_no_Level()
    {
        var (clubId, manager) = await ClubAsync();
        var leaver = await MemberAsync(manager, clubId, "Lee Leaver", level: 3);
        var created = await CreatedAsync(manager, clubId);
        await RepliedAsync(leaver, created.Id, Today, "In");

        (await leaver.Client.DeleteAsync($"/players/{leaver.PlayerId}/clubs/{clubId}")).EnsureSuccessStatusCode();

        // Their reply stays (ADR-0038), and their Level went with the membership.
        var entry = Assert.Single(await InsAsync(manager, created.Id, Today));
        Assert.Equal(("Lee Leaver", (int?)null), (entry.Name, entry.Details!.Level));
    }
}
