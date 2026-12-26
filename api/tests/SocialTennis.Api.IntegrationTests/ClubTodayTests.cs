using System.Net.Http.Json;
using SocialTennis.Api.Features.Clubs.Contracts;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>A page that starts from today takes it from here, not from the web server's clock (ADR-0016).</summary>
public class ClubTodayTests(ClockedTestFactory factory) : IClassFixture<ClockedTestFactory>
{
    [Fact]
    public async Task A_Club_in_the_list_says_what_day_it_is_where_the_Club_is()
    {
        var admin = await factory.AdminClientAsync();
        var clubId = await factory.NewClubAsync();

        var club = (await admin.GetFromJsonAsync<GetClubsResponse>("/clubs"))!.Clubs.Single(c => c.Id == clubId);

        // The clock's 23:30 UTC on 10 July is 00:30 on 11 July in London, on summer time.
        Assert.Equal(new DateOnly(ClockedTestFactory.Start.Year, 7, 11), club.Today);
    }
}
