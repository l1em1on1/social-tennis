using System.Net.Http.Json;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// Rating per Club (ADR-0044): each Club works out its own members' Ratings, and a Social reads the Rating in its own
/// Club, for its list and its draw.
/// </summary>
public partial class SocialsTests
{
    /// <summary>
    /// A member of <paramref name="home"/> at <paramref name="homeRating"/> there, worked out from results, who joins a
    /// second Club that works them out at <paramref name="awayRating"/>. Both Clubs use it. Returns them and the second
    /// Club with its manager.
    /// </summary>
    private async Task<(Person Member, Guid AwayId, HttpClient AwayManager)> RatedInTwoClubsAsync(
        HttpClient homeManager, Guid home, string name, int homeRating, int awayRating)
    {
        var member = await MemberAsync(homeManager, home, name);
        await factory.WorkedOutAsync(home, member.PlayerId, homeRating);
        await SwitchedAsync(homeManager, home, true);
        var (away, awayManager) = await ClubAsync();
        (await factory.AskToJoinAsync(member.Client, away, member.PlayerId)).EnsureSuccessStatusCode();
        (await awayManager.PutAsync($"/clubs/{away}/members/{member.PlayerId}/approval", null)).EnsureSuccessStatusCode();
        await factory.WorkedOutAsync(away, member.PlayerId, awayRating);
        await SwitchedAsync(awayManager, away, true);
        return (member, away, awayManager);
    }

    /// <summary>A member worked out at <paramref name="rating"/>.</summary>
    private async Task<Person> WorkedOutMemberAsync(HttpClient manager, Guid clubId, string name, int rating)
    {
        var member = await MemberAsync(manager, clubId, name);
        await factory.WorkedOutAsync(clubId, member.PlayerId, rating);
        return member;
    }

    [Fact]
    public async Task Each_Clubs_list_shows_its_own_Rating()
    {
        var (riverside, riversideManager) = await ClubAsync();
        var (alex, hillside, hillsideManager) = await RatedInTwoClubsAsync(riversideManager, riverside, "Alex", homeRating: 1_950, awayRating: 1_300);
        var atRiverside = await CreatedAsync(riversideManager, riverside);
        var atHillside = await CreatedAsync(hillsideManager, hillside);

        await RepliedAsync(alex, atRiverside.Id, Today, "In");
        await RepliedAsync(alex, atHillside.Id, Today, "In");

        Assert.Equal(1_950, Assert.Single(await InsAsync(riversideManager, atRiverside.Id, Today)).Details!.Rating);
        Assert.Equal(1_300, Assert.Single(await InsAsync(hillsideManager, atHillside.Id, Today)).Details!.Rating);
    }

    [Fact]
    public async Task The_draw_orders_by_the_Rating_in_the_Socials_own_Club()
    {
        var (clubId, manager) = await ClubAsync();
        // No Levels, so the Ratings are the order. A is the strongest here, at 2,500, and the weakest elsewhere, at 900.
        var (a, _, _) = await RatedInTwoClubsAsync(manager, clubId, "A", homeRating: 2_500, awayRating: 900);
        var b = await WorkedOutMemberAsync(manager, clubId, "B", 2_400);
        var c = await WorkedOutMemberAsync(manager, clubId, "C", 2_300);
        var d = await WorkedOutMemberAsync(manager, clubId, "D", 2_200);
        var created = await CreatedAsync(manager, clubId);
        // In the other order, so the list alone would put A last.
        foreach (var person in new[] { d, c, b, a })
        {
            await RepliedAsync(person, created.Id, Today, "In");
        }

        await MadeDrawAsync(manager, created.Id, Today);

        // Round 1 by strength: the best and the weakest against the two in the middle. Read as a 900, A would partner B.
        Assert.Equal("AD-BC", (await RoundsAsync(manager, created.Id, Today))[0]);
    }

    [Fact]
    public async Task A_Player_who_left_the_Club_stays_on_the_list_at_1000()
    {
        var (clubId, manager) = await ClubAsync();
        var leaver = await MemberAsync(manager, clubId, "Lee Leaver", level: 3);
        await factory.WorkedOutAsync(clubId, leaver.PlayerId, 1_900);
        await SwitchedAsync(manager, clubId, true);
        var created = await CreatedAsync(manager, clubId);
        await RepliedAsync(leaver, created.Id, Today, "In");

        (await leaver.Client.DeleteAsync($"/players/{leaver.PlayerId}/clubs/{clubId}")).EnsureSuccessStatusCode();

        // Their reply stays (ADR-0038), and their Level and Rating went with the membership: they read as anyone new does.
        var entry = Assert.Single(await InsAsync(manager, created.Id, Today));
        Assert.Equal(("Lee Leaver", null, 1_000), (entry.Name, entry.Details!.Level, entry.Details.Rating));
    }
}
