using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Features.PastResults.Contracts;
using SocialTennis.Api.Features.Socials.Contracts;
using SocialTennis.Api.Jobs;

namespace SocialTennis.Api.IntegrationTests;

public partial class SocialsTests
{
    [Fact]
    public async Task Social_past_results_keep_club_and_event_files_separate_and_count_only_saved_games()
    {
        var (clubId, manager) = await ClubAsync();
        var pat = await MemberAsync(manager, clubId, "Pat Ash");
        var admin = await factory.AdminClientAsync();
        var first = (await CreatedAsync(manager, clubId, Settings("First"))).Id;
        var second = (await CreatedAsync(manager, clubId, Settings("Second"))).Id;
        var (elsewhere, _) = await ClubAsync();
        var date = InWords(Today.AddDays(-5));
        var clubFile = await SavedAsync(clubId, SinglesOnly([date, "Pat Ash", "Club Only", 6, 1]));
        var path = $"/clubs/{clubId}/past-results";

        Task<Guid> Preview(Guid socialId, string other, int score) =>
            SocialPreviewAsync(clubId, socialId, SinglesOnly([date, "Pat Ash", other, 6, score]));

        Task<HttpResponseMessage> Save(Guid socialId, Guid id) =>
            admin.PutAsJsonAsync($"{path}/{id}?socialId={socialId}", NoChoices);

        async Task<StatsResponse> Stats() => (await pat.Client.GetFromJsonAsync<StatsResponse>($"/clubs/{clubId}/stats"))!;
        async Task<GetSocialStatsResponse> Event(Guid socialId) =>
            (await pat.Client.GetFromJsonAsync<GetSocialStatsResponse>($"/socials/{socialId}/stats"))!;
        async Task<GetUnclaimedPlayersResponse> Unclaimed() =>
            (await manager.GetFromJsonAsync<GetUnclaimedPlayersResponse>($"/clubs/{clubId}/unclaimed-players"))!;

        Assert.Equal(HttpStatusCode.NotFound, (await admin.GetAsync($"/clubs/{elsewhere}/past-results?socialId={first}")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await manager.GetAsync($"{path}?socialId={first}")).StatusCode);
        var a = await Preview(first, "Private Name", 2);
        var b = await Preview(second, "Private Name", 3);
        Assert.Equal(0, (await Stats()).Results);
        Assert.Equal(HttpStatusCode.NotFound, (await Save(second, a)).StatusCode);
        (await Save(first, a)).EnsureSuccessStatusCode();
        (await Save(second, b)).EnsureSuccessStatusCode();
        var stats = await Stats();
        Assert.Equal((2, 17), (stats.Results, stats.Games));
        Assert.Equal(2, Assert.Single(stats.Players).Wins);
        var history = await Event(first);
        Assert.Equal((1, 1), (history.Weeks, history.Results));
        Assert.DoesNotContain(history.Players, p => p.Name == "Private Name");
        Assert.Equal(2, Assert.Single(history.Players, p => p.Yours).GamesAgainst);
        Assert.Equal(JobRunner.Succeeded, await WorkOutRatingsAsync());
        Assert.True((await WorkedOutAsync(manager, clubId))[pat.PlayerId] > 1000);

        var duplicate = await Preview(first, "club  ONLY", 1);
        Assert.Equal(HttpStatusCode.Conflict, (await Save(first, duplicate)).StatusCode);
        Assert.Equal(1, (await Event(first)).Results);
        var replacement = await Preview(first, "Replacement", 4);
        (await Save(first, replacement)).EnsureSuccessStatusCode();
        Assert.Equal(2, (await Stats()).Results);
        Assert.Equal(3, (await Unclaimed()).Players.Count);
        (await admin.DeleteAsync($"{path}/{replacement}?socialId={first}")).EnsureSuccessStatusCode();
        Assert.Equal(0, (await Event(first)).Results);
        Assert.Equal(1, (await Event(second)).Results);
        Assert.Equal(1, (await Stats()).Results);
        Assert.Equal(2, (await Unclaimed()).Players.Count);
        (await admin.DeleteAsync($"/clubs/{clubId}/socials/{second}")).EnsureSuccessStatusCode();
        Assert.Single((await Unclaimed()).Players);
        Assert.Equal(clubFile, (await PastResultsAsync(clubId)).Saved!.Id);
    }

    private async Task<Guid> SocialPreviewAsync(Guid clubId, Guid socialId, TestWorkbook workbook)
    {
        using var form = new MultipartFormDataContent();
        var content = new ByteArrayContent(workbook.ToBytes());
        content.Headers.ContentType = new MediaTypeHeaderValue("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
        form.Add(content, "file", "results.xlsx");
        var path = $"/clubs/{clubId}/past-results?socialId={socialId}";
        var response = await (await factory.AdminClientAsync()).PostAsync(path, form);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Assert.Equal(path, response.Headers.Location?.OriginalString);
        return (await response.Content.ReadFromJsonAsync<UploadPastResultsResponse>())!.Id;
    }

    [Fact]
    public async Task Social_past_results_match_shared_names_per_file_and_filter_by_played_date()
    {
        var (clubId, manager) = await ClubAsync();
        var sam = await MemberAsync(manager, clubId, "Sam Lee");
        var other = await MemberAsync(manager, clubId, "Sam Lee");
        var admin = await factory.AdminClientAsync();

        async Task Record(string name, Guid playerId, DateOnly day, int won, int lost)
        {
            var socialId = (await CreatedAsync(manager, clubId, Settings(name))).Id;
            var id = await SocialPreviewAsync(clubId, socialId, SinglesOnly([InWords(day), "Sam Lee", "Opponent", won, lost]));
            var pick = new SavePastResultsRequest([], [new("Sam Lee", playerId)]);
            (await admin.PutAsJsonAsync($"/clubs/{clubId}/past-results/{id}?socialId={socialId}", pick)).EnsureSuccessStatusCode();
        }

        await Record("Autumn", sam.PlayerId, Today.AddDays(-120), 6, 1);
        await Record("Winter", other.PlayerId, Today.AddDays(-7), 1, 6);
        var path = $"/clubs/{clubId}/stats";
        var stats = (await sam.Client.GetFromJsonAsync<StatsResponse>(path))!;
        Assert.Equal(1, Assert.Single(stats.Players, p => p.Yours).Wins);
        var recent = (await sam.Client.GetFromJsonAsync<StatsResponse>(path + "?recent=true"))!;
        Assert.False(Assert.Single(recent.Players).Yours);
        Assert.Equal(JobRunner.Succeeded, await WorkOutRatingsAsync());
        var ratings = await WorkedOutAsync(manager, clubId);
        Assert.True(ratings[sam.PlayerId] > 1000);
        Assert.True(ratings[other.PlayerId] < 1000);
    }
}
