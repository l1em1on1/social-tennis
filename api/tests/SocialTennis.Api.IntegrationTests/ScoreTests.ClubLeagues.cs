using System.Net.Http.Json;
using SocialTennis.Api.Features.Auth.Contracts;
using SocialTennis.Api.Features.Leagues.Contracts;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>A Club's Leagues on Manage: those still to end, and on a page of their own, those that have.</summary>
public partial class ScoreTests
{
    [Fact]
    public async Task A_Clubs_Leagues_are_those_still_to_end_or_those_ended_each_counting_the_ended()
    {
        var (manager, clubId) = await ClubAsync();
        // Each a month, July: one not started, one whose last Stage is under way, and three whose last Stage has closed,
        // one of them with someone asking to join, which still needs its managers.
        async Task<Guid> LeagueAsync(string name, bool start = true, bool end = false)
        {
            var response = await manager.PostAsJsonAsync($"/clubs/{clubId}/leagues", new
            {
                name,
                type = "SinglesMixed",
                structure = "Divisional",
                startDate = $"{Year}-07-01",
                endDate = $"{Year}-07-31",
                stageLength = new { count = 1, unit = "Months" },
                stageRoll = "Manual",
                scoreFormat = OneSetOf6,
            });
            var leagueId = (await response.Content.ReadFromJsonAsync<CreateLeagueResponse>())!.Id;
            if (!start)
            {
                return leagueId;
            }

            var ann = await ParticipantAsync(manager, clubId, leagueId, $"Ann {name}");
            var bob = await ParticipantAsync(manager, clubId, leagueId, $"Bob {name}");
            var teams = await ManagedAsync(manager, leagueId);
            await StartAsync(manager, leagueId, [TeamOf(teams, ann.PlayerId), TeamOf(teams, bob.PlayerId)]);
            if (end)
            {
                var ladder = await LadderOfAsync(manager, leagueId);
                (await VoidAsync(manager, ladder.Divisions.Single().Games.Single().Id)).EnsureSuccessStatusCode();
                (await CloseAsync(manager, leagueId, [[.. ladder.Divisions.Single().Standings.Select(s => s.TeamId)]])).EnsureSuccessStatusCode();
            }
            return leagueId;
        }
        var notStarted = await LeagueAsync("Aces", start: false);
        var underWay = await LeagueAsync("Baseline");
        var ended = await LeagueAsync("Court", end: true);
        var endedToo = await LeagueAsync("Deuce", end: true);
        var asked = await LeagueAsync("Ends", end: true);
        var eve = await MemberAsync(manager, clubId, "Eve");
        (await eve.Client.PostAsJsonAsync($"/leagues/{asked}/join-requests", new { playerId = eve.PlayerId })).EnsureSuccessStatusCode();

        // Jo, a League manager, runs one still to end and one ended.
        var jo = await MemberAsync(manager, clubId, "Jo");
        var joId = (await jo.Client.GetFromJsonAsync<GetCurrentUserResponse>("/auth/me"))!.UserId;
        (await manager.PutAsync($"/clubs/{clubId}/league-managers/{joId}", null)).EnsureSuccessStatusCode();
        (await manager.PutAsync($"/leagues/{underWay}/managers/{joId}", null)).EnsureSuccessStatusCode();
        (await manager.PutAsync($"/leagues/{ended}/managers/{joId}", null)).EnsureSuccessStatusCode();

        // Latest start first, then by name: these all start on 1 July.
        // Each says whether it has ended, the one kept back by its request too.
        Guid[] hasEnded = [ended, endedToo, asked];
        async Task AssertListAsync(HttpClient client, string query, Guid[] leagues, int endedCount)
        {
            var list = (await client.GetFromJsonAsync<GetClubLeaguesResponse>($"/clubs/{clubId}/leagues{query}"))!;
            Assert.Equal(leagues, list.Leagues.Select(l => l.Id));
            Assert.Equal(leagues.Select(hasEnded.Contains), list.Leagues.Select(l => l.Ended));
            Assert.Equal((leagues.Length, endedCount), (list.Page.Total, list.EndedCount));
        }
        await AssertListAsync(manager, "", [notStarted, underWay, asked], 2);
        await AssertListAsync(manager, "?ended=true", [ended, endedToo], 2);
        await AssertListAsync(jo.Client, "", [underWay], 1);
        await AssertListAsync(jo.Client, "?ended=true", [ended], 1);
    }
}
