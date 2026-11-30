using System.Net.Http.Json;
using SocialTennis.Api.Features.Clubs.Contracts;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// Each Club in the list says what day it is there (ADR-0016), so a page that starts from today (a new League's
/// start date) takes it from the API, by the Club's time zone and the API's clock, not the web server's.
/// </summary>
public class ClubTodayTests(ClockedTestFactory factory) : IClassFixture<ClockedTestFactory>
{
    [Fact]
    public async Task A_Club_in_the_list_says_what_day_it_is_where_the_Club_is()
    {
        var admin = await factory.AdminClientAsync();
        var created = await (await admin.PostAsJsonAsync("/clubs", new { name = $"Today Club {Guid.NewGuid():N}" }))
            .Content.ReadFromJsonAsync<CreateClubResponse>();

        var club = (await admin.GetFromJsonAsync<GetClubsResponse>("/clubs"))!.Clubs.Single(c => c.Id == created!.Id);

        // The clock's 23:30 UTC on 10 July is 00:30 on 11 July in London, on summer time.
        Assert.Equal(new DateOnly(ClockedTestFactory.Start.Year, 7, 11), club.Today);
    }
}
