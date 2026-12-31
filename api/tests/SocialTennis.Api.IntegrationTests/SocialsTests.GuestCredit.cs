using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using SocialTennis.Api.Features.Clubs.Contracts;
using SocialTennis.Api.Features.Socials.Contracts;
using SocialTennis.Api.Jobs;

namespace SocialTennis.Api.IntegrationTests;

public partial class SocialsTests
{
    [Fact]
    public async Task Guest_credit_follows_a_correction_without_changing_the_draw_or_who_can_score()
    {
        var (clubId, manager, social, people) = await DrawingAsync("ABC", "", ("keepScores", true), ("showRatingsToMembers", true));
        var member = await MemberAsync(manager, clubId, "Lou");
        var (_, outside) = await ClubAsync();
        (await AddGuestAsync(manager, social, Today, new { name = "Lou Guest" })).EnsureSuccessStatusCode();
        await MadeDrawAsync(manager, social, Today);
        factory.Clock.Now = London(Today, 19, 15);
        var game = await GameIdAsync(manager, social, Today, 1, 1);
        await ScoredAsync(manager, social, Today, game, 6, 2);
        var path = $"/clubs/{clubId}/members/{member.PlayerId}/guest-results";
        var guests = (await manager.GetFromJsonAsync<GetGuestResultsResponse>(path))!;
        var guest = Assert.Single(guests.Results);
        Assert.Equal("Lou Guest", guest.GuestName);
        Assert.Empty((await manager.GetFromJsonAsync<GetGuestResultsResponse>($"{path}?q=Elsewhere"))!.Results);
        var link = new SetGuestCreditRequest(true, [new(game, guest.Place)]);
        Assert.Equal(HttpStatusCode.NotFound, (await outside.GetAsync(path)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await outside.PutAsJsonAsync(path, link)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await member.Client.GetAsync(path)).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await manager.PutAsJsonAsync(
            $"/clubs/{clubId}/members/{people['A'].PlayerId}/guest-results", link)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await manager.PutAsJsonAsync(path, link)).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await manager.PutAsJsonAsync(path, link)).StatusCode);

        var shown = await GameAsync(member.Client, social, Today, 1, 1);
        var holder = Assert.Single(shown.Side1.Concat(shown.Side2), p => p.Guest);
        Assert.Equal("Lou Guest", holder.Name);
        Assert.Null(holder.PlayerId);
        Assert.Equal(member.PlayerId, holder.Credit!.PlayerId);
        Assert.False(shown.CanScore);
        await ScoredAsync(manager, social, Today, game, 4, 4, shown.Score!.Version);
        var stats = $"/socials/{social}/stats";
        foreach (var query in new[] { "", "?recent=true" })
        {
            var rows = (await member.Client.GetFromJsonAsync<GetSocialStatsResponse>(stats + query))!.Players;
            Assert.Equal(4, rows.Count);
            Assert.Equal(1, Assert.Single(rows, p => p.Yours).Draws);
            Assert.DoesNotContain(rows, p => p.GuestDate != null);
        }

        var club = await member.Client.GetFromJsonAsync<JsonElement>($"/clubs/{clubId}/stats");
        var own = Assert.Single(club.GetProperty("players").EnumerateArray(), p => p.GetProperty("yours").GetBoolean());
        Assert.Equal(1, own.GetProperty("draws").GetInt32());
        Assert.Equal(JobRunner.Succeeded, await WorkOutRatingsAsync());
        Assert.Single((await SocialAsync(member.Client, social)).YourRatings);
        Assert.NotNull((await WorkedOutAsync(manager, clubId))[member.PlayerId]);

        var undo = link with { Link = false };
        Assert.Equal(HttpStatusCode.NotFound, (await outside.PutAsJsonAsync(path, undo)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await manager.PutAsJsonAsync(path, undo)).StatusCode);
        var restored = Assert.Single((await manager.GetFromJsonAsync<GetGuestResultsResponse>(path))!.Results);
        Assert.Equal(("Lou Guest", 4, 4), (restored.GuestName, restored.GamesFor, restored.GamesAgainst));
        Assert.Equal(JobRunner.Succeeded, await WorkOutRatingsAsync());
        Assert.Empty((await SocialAsync(member.Client, social)).YourRatings);
    }

    [Fact]
    public async Task Guest_credit_keeps_equal_names_separate_and_rejects_a_second_place_in_the_same_round()
    {
        var (clubId, manager, social, _) = await DrawingAsync("AB", "", ("keepScores", true));
        var member = await MemberAsync(manager, clubId, "Lou");
        var path = $"/clubs/{clubId}/members/{member.PlayerId}/guest-results";
        for (var i = 0; i < 2; i++)
        {
            (await AddGuestAsync(manager, social, Today, new { name = "Lou" })).EnsureSuccessStatusCode();
        }

        await MadeDrawAsync(manager, social, Today);
        factory.Clock.Now = London(Today, 19, 15);
        await ScoredAsync(manager, social, Today, await GameIdAsync(manager, social, Today, 1, 1), 6, 2);
        var guests = (await manager.GetFromJsonAsync<GetGuestResultsResponse>(path))!.Results;
        Assert.Equal(2, guests.Count);
        var both = new SetGuestCreditRequest(true, [.. guests.Select(g => new GuestResultKey(g.GameId, g.Place))]);
        Assert.Equal(HttpStatusCode.Conflict, (await manager.PutAsJsonAsync(path, both)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await manager.PutAsJsonAsync(path, both with { Results = [both.Results[1]] })).StatusCode);
        var linked = Assert.Single((await manager.GetFromJsonAsync<GetGuestResultsResponse>($"{path}?linked=true"))!.Results);
        Assert.Equal(guests[1].Place, linked.Place);
        Assert.Empty((await manager.GetFromJsonAsync<GetGuestResultsResponse>(path))!.Results);
    }

    [Fact]
    public async Task Guest_credit_survives_list_removal_and_can_be_undone_after_the_name_expires()
    {
        var (clubId, manager, social, _) = await DrawingAsync("ABC", "", ("keepScores", true));
        var member = await MemberAsync(manager, clubId, "Lou");
        (await AddGuestAsync(manager, social, Today, new { name = "Lou" })).EnsureSuccessStatusCode();
        await MadeDrawAsync(manager, social, Today);
        factory.Clock.Now = London(Today, 19, 15);
        var game = await GameIdAsync(manager, social, Today, 1, 1);
        await ScoredAsync(manager, social, Today, game, 6, 2);
        (await TakeOffAsync(manager, social, Today, await EntryOfAsync(manager, social, Today, "Lou"))).EnsureSuccessStatusCode();
        var path = $"/clubs/{clubId}/members/{member.PlayerId}/guest-results";
        var guest = Assert.Single((await manager.GetFromJsonAsync<GetGuestResultsResponse>(path))!.Results);
        var link = new SetGuestCreditRequest(true, [new(game, guest.Place)]);
        (await manager.PutAsJsonAsync(path, link)).EnsureSuccessStatusCode();
        var email = (await MeAsync(manager)).Email;
        factory.Clock.Now = London(Today.AddMonths(25), 12, 0);
        var later = await factory.CreateSignedInClientAsync(email);
        var linked = Assert.Single((await later.GetFromJsonAsync<GetGuestResultsResponse>($"{path}?linked=true"))!.Results);
        Assert.Null(linked.GuestName);
        (await later.PutAsJsonAsync(path, link with { Link = false })).EnsureSuccessStatusCode();
        Assert.Empty((await later.GetFromJsonAsync<GetGuestResultsResponse>(path))!.Results);
        Assert.Equal(HttpStatusCode.Conflict, (await later.PutAsJsonAsync(path, link)).StatusCode);
    }

    [Fact]
    public async Task Guest_credit_shows_the_weeks_court_and_only_allows_undo_after_leaving()
    {
        var (clubId, manager, social, _) = await DrawingAsync("ABC", "", ("keepScores", true));
        var member = await MemberAsync(manager, clubId, "Lou");
        var (_, outside) = await ClubAsync();
        var courts = await CourtIdsAsync(manager, clubId, 6, 8);
        (await EditWeekAsync(manager, social, Today, With(WeekSettings(), ("courtIds", courts)))).EnsureSuccessStatusCode();
        (await AddGuestAsync(manager, social, Today, new { name = "Lou" })).EnsureSuccessStatusCode();
        await MadeDrawAsync(manager, social, Today);
        factory.Clock.Now = London(Today, 19, 15);
        var game = await GameIdAsync(manager, social, Today, 1, 1);
        await ScoredAsync(manager, social, Today, game, 6, 2);
        var members = $"/clubs/{clubId}/members";
        var path = $"{members}/{member.PlayerId}/guest-results";
        var guest = Assert.Single((await manager.GetFromJsonAsync<GetGuestResultsResponse>(path))!.Results);
        Assert.Equal(6, guest.CourtNumber);
        var link = new SetGuestCreditRequest(true, [new(game, guest.Place)]);
        (await manager.PutAsJsonAsync(path, link)).EnsureSuccessStatusCode();
        (await manager.DeleteAsync($"{members}/{member.PlayerId}")).EnsureSuccessStatusCode();

        var former = Assert.Single((await manager.GetFromJsonAsync<GetClubMembersResponse>(members))!.FormerGuestPlayers);
        Assert.Equal(member.PlayerId, former.PlayerId);
        Assert.Equal(HttpStatusCode.NotFound, (await manager.GetAsync(path)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await manager.PutAsJsonAsync(path, link)).StatusCode);
        var linked = (await manager.GetFromJsonAsync<GetGuestResultsResponse>($"{path}?linked=true"))!;
        Assert.True(linked.Former);
        Assert.Equal(6, Assert.Single(linked.Results).CourtNumber);
        var undo = link with { Link = false };
        Assert.Equal(HttpStatusCode.NotFound, (await outside.PutAsJsonAsync(path, undo)).StatusCode);
        (await manager.PutAsJsonAsync(path, undo)).EnsureSuccessStatusCode();
        Assert.Empty((await manager.GetFromJsonAsync<GetClubMembersResponse>(members))!.FormerGuestPlayers);
        Assert.Equal(HttpStatusCode.NotFound, (await manager.GetAsync($"{path}?linked=true")).StatusCode);
    }
}
