using System.Net.Http.Json;
using System.Text.Json;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>The Socials tab's one read: each Club's list, and each running Social's next week, as their own reads give them.</summary>
public partial class SocialsTests
{
    [Fact]
    public async Task A_member_reads_each_of_their_Clubs_Socials_with_each_next_week_in_one_go()
    {
        var (riverside, riversideManager) = await ClubAsync();
        var (hillside, hillsideManager) = await ClubAsync();
        var (asked, _) = await ClubAsync();
        var ann = await MemberAsync(riversideManager, riverside, "Ann Member");
        (await factory.AskToJoinAsync(ann.Client, hillside, ann.PlayerId)).EnsureSuccessStatusCode();
        (await hillsideManager.PutAsync($"/clubs/{hillside}/members/{ann.PlayerId}/approval", null)).EnsureSuccessStatusCode();
        // A Club she has only asked to join isn't hers yet.
        (await factory.AskToJoinAsync(ann.Client, asked, ann.PlayerId)).EnsureSuccessStatusCode();

        var running = await CreatedAsync(riversideManager, riverside, Settings("Tuesday Social"));
        var ended = await CreatedAsync(riversideManager, riverside, Settings("Spring Social"));
        (await riversideManager.PostAsync($"/socials/{ended.Id}/end", null)).EnsureSuccessStatusCode();
        await CreatedAsync(hillsideManager, hillside, Settings("Hillside Social"));
        await RepliedAsync(ann, running.Id, Today, "In");

        var read = (await ann.Client.GetFromJsonAsync<GetMemberSocialsResponse>("/socials"))!;

        Assert.Equal(new[] { riverside, hillside }.Order(), read.Clubs.Select(c => c.Id).Order());
        Assert.Equal(read.Clubs.OrderBy(c => c.Name, StringComparer.Ordinal).Select(c => c.Id), read.Clubs.Select(c => c.Id));
        Assert.Equal(2, read.Page.Total);
        foreach (var club in read.Clubs)
        {
            var listed = (await ann.Client.GetFromJsonAsync<GetClubSocialsResponse>($"/clubs/{club.Id}/socials"))!;
            Assert.Equal(Json(listed.Socials), Json(club.Socials.Select(s => s.Social)));
            foreach (var (social, week) in club.Socials)
            {
                var expected = social.NextSession is { } next && social.EndedAt is null
                    ? await ann.Client.GetFromJsonAsync<GetSocialSessionResponse>($"/socials/{social.Id}/sessions/{Iso(next.Date)}")
                    : null;
                Assert.Equal(Json(expected), Json(week));
            }
        }

        var riversides = read.Clubs.Single(c => c.Id == riverside).Socials;
        Assert.Equal(["Tuesday Social", "Spring Social"], riversides.Select(s => s.Social.Name));
        Assert.Null(riversides[1].Week);
        Assert.Equal(SocialAnswer.In, Assert.Single(riversides[0].Week!.YourPlayers).Answer);
    }

    [Fact]
    public async Task Someone_in_no_Club_reads_no_Socials()
    {
        var client = await factory.CreateSignedInClientAsync();

        var read = (await client.GetFromJsonAsync<GetMemberSocialsResponse>("/socials"))!;

        Assert.Empty(read.Clubs);
        Assert.Equal(0, read.Page.Total);
    }

    private static string Json(object? value) => JsonSerializer.Serialize(value, JsonSerializerOptions.Web);
}
