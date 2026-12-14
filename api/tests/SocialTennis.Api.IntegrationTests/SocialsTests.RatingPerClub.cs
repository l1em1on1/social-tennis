using System.Net.Http.Json;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// Rating per Club (ADR-0044): each Club rates its own members, and a Social reads the Rating in its own Club, for its
/// list and its draw.
/// </summary>
public partial class SocialsTests
{
    /// <summary>
    /// A member of <paramref name="home"/> at <paramref name="homeRating"/> there, who joins a second Club that rates
    /// them <paramref name="awayRating"/>. Returns them and the second Club with its manager.
    /// </summary>
    private async Task<(Person Member, Guid AwayId, HttpClient AwayManager)> RatedInTwoClubsAsync(
        HttpClient homeManager, Guid home, string name, int homeRating, int awayRating)
    {
        var member = await MemberAsync(homeManager, home, name, rating: homeRating);
        var (away, awayManager) = await ClubAsync();
        (await factory.AskToJoinAsync(member.Client, away, member.PlayerId)).EnsureSuccessStatusCode();
        (await awayManager.PutAsync($"/clubs/{away}/members/{member.PlayerId}/approval", null)).EnsureSuccessStatusCode();
        (await awayManager.PutAsJsonAsync($"/clubs/{away}/members/{member.PlayerId}/rating", new { rating = awayRating }))
            .EnsureSuccessStatusCode();
        return (member, away, awayManager);
    }

    [Fact]
    public async Task Each_Clubs_list_shows_its_own_Rating()
    {
        var (riverside, riversideManager) = await ClubAsync();
        var (alex, hillside, hillsideManager) = await RatedInTwoClubsAsync(riversideManager, riverside, "Alex", homeRating: 50, awayRating: 3);
        var atRiverside = await CreatedAsync(riversideManager, riverside);
        var atHillside = await CreatedAsync(hillsideManager, hillside);

        await RepliedAsync(alex, atRiverside.Id, Today, "In");
        await RepliedAsync(alex, atHillside.Id, Today, "In");

        Assert.Equal(50, Assert.Single(await InsAsync(riversideManager, atRiverside.Id, Today)).Details!.Rating);
        Assert.Equal(3, Assert.Single(await InsAsync(hillsideManager, atHillside.Id, Today)).Details!.Rating);
    }

    [Fact]
    public async Task The_draw_orders_by_the_Rating_in_the_Socials_own_Club()
    {
        var (clubId, manager) = await ClubAsync();
        // No Levels, so the Ratings are the order. A is the strongest here, a 50, and the weakest elsewhere, a 1.
        var (a, _, _) = await RatedInTwoClubsAsync(manager, clubId, "A", homeRating: 50, awayRating: 1);
        var b = await MemberAsync(manager, clubId, "B", rating: 40);
        var c = await MemberAsync(manager, clubId, "C", rating: 30);
        var d = await MemberAsync(manager, clubId, "D", rating: 20);
        var created = await CreatedAsync(manager, clubId);
        // In the other order, so the list alone would put A last.
        foreach (var person in new[] { d, c, b, a })
        {
            await RepliedAsync(person, created.Id, Today, "In");
        }

        await MadeDrawAsync(manager, created.Id, Today);

        // Round 1 by strength: the best and the weakest against the two in the middle. Read as a 1, A would partner B.
        Assert.Equal("AD-BC", (await RoundsAsync(manager, created.Id, Today))[0]);
    }

    [Fact]
    public async Task A_Player_who_left_the_Club_stays_on_the_list_at_Rating_1()
    {
        var (clubId, manager) = await ClubAsync();
        var leaver = await MemberAsync(manager, clubId, "Lee Leaver", rating: 7);
        var created = await CreatedAsync(manager, clubId);
        await RepliedAsync(leaver, created.Id, Today, "In");

        (await leaver.Client.DeleteAsync($"/players/{leaver.PlayerId}/clubs/{clubId}")).EnsureSuccessStatusCode();

        // Their reply stays (ADR-0038), and their Rating went with the membership: they read as anyone new does.
        var entry = Assert.Single(await InsAsync(manager, created.Id, Today));
        Assert.Equal(("Lee Leaver", 1), (entry.Name, entry.Details!.Rating));
    }
}
