using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Leagues.Contracts;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>A League that has ended is nothing to join: its last close deletes the Join Requests still waiting, and asking after it is refused.</summary>
public partial class ScoreTests
{
    /// <summary>A doubles League from 1 July to <paramref name="endDate"/>, in monthly Stages: Ann and Bob over Cat and Dan, their Game not played.</summary>
    private async Task<(HttpClient Manager, Guid ClubId, Guid LeagueId, Guid[] Teams)> DoublesFromJulyAsync(string endDate)
    {
        var (clubId, manager) = await ClubAsync();
        var leagueId = await NewLeagueAsync(manager, clubId, OneSetOf6, type: "DoublesMix", endDate: endDate);
        var players = new List<Guid>();
        foreach (var name in new[] { "Ann", "Bob", "Cat", "Dan" })
        {
            players.Add((await ParticipantAsync(manager, clubId, leagueId, name)).PlayerId);
        }
        foreach (var (first, second) in new[] { (0, 1), (2, 3) })
        {
            (await manager.PostAsJsonAsync($"/leagues/{leagueId}/teams", new { firstPlayerId = players[first], secondPlayerId = players[second] }))
                .EnsureSuccessStatusCode();
        }
        var league = await LeagueAsync(manager, leagueId);
        Guid[] teams = [TeamOf(league, players[0]), TeamOf(league, players[2])];
        await StartAsync(manager, leagueId, teams);
        (await VoidAsync(manager, (await LadderOfAsync(manager, leagueId)).Divisions.Single().Games.Single().Id)).EnsureSuccessStatusCode();
        return (manager, clubId, leagueId, teams);
    }

    private static Task<HttpResponseMessage> AskToJoinAsync((HttpClient Client, Guid PlayerId) player, Guid leagueId, Guid? partnerId = null) =>
        player.Client.PostAsJsonAsync($"/leagues/{leagueId}/join-requests", new { playerId = player.PlayerId, partnerId });

    private static async Task<List<Guid>> LeagueIdsAsync((HttpClient Client, Guid PlayerId) player) =>
        [.. (await player.Client.GetFromJsonAsync<GetPlayerLeaguesResponse>($"/players/{player.PlayerId}/leagues"))!.Leagues.Select(l => l.Id)];

    /// <summary>The League's Join Requests as stored, by asker.</summary>
    private async Task<List<(Guid PlayerId, LeagueJoinRequestStatus Status)>> JoinRequestsAsync(Guid leagueId)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<TennisDbContext>();
        var requests = await db.LeagueJoinRequests.Where(r => r.LeagueId == leagueId).Select(r => new { r.PlayerId, r.Status }).ToListAsync();
        return [.. requests.Select(r => (r.PlayerId, r.Status)).Order()];
    }

    /// <summary>
    /// A Join Request waiting on a League that has ended, as one made before last closes deleted those still waiting:
    /// the API makes none now.
    /// </summary>
    private async Task WaitingJoinRequestAsync(Guid leagueId, Guid playerId)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<TennisDbContext>();
        db.LeagueJoinRequests.Add(new LeagueJoinRequest
        {
            LeagueId = leagueId,
            PlayerId = playerId,
            Status = LeagueJoinRequestStatus.Pending,
            RequestedAt = factory.Clock.Now,
        });
        await db.SaveChangesAsync();
    }

    [Fact]
    public async Task The_last_close_deletes_the_Join_Requests_still_waiting_and_an_ended_League_is_nothing_to_join()
    {
        var (manager, clubId, leagueId, teams) = await DoublesFromJulyAsync(endDate: $"{Year}-07-31");
        // Eve asks with Fay, and Gil alone: both wait. Hal is turned down, and Ivy let in.
        var eve = await MemberAsync(manager, clubId, "Eve");
        var fay = await MemberAsync(manager, clubId, "Fay");
        var gil = await MemberAsync(manager, clubId, "Gil");
        var hal = await MemberAsync(manager, clubId, "Hal");
        var ivy = await MemberAsync(manager, clubId, "Ivy");
        (await AskToJoinAsync(eve, leagueId, fay.PlayerId)).EnsureSuccessStatusCode();
        foreach (var player in new[] { gil, hal, ivy })
        {
            (await AskToJoinAsync(player, leagueId)).EnsureSuccessStatusCode();
        }
        (await manager.PutAsync($"/leagues/{leagueId}/join-requests/{hal.PlayerId}/rejection", null)).EnsureSuccessStatusCode();
        (await manager.PutAsync($"/leagues/{leagueId}/join-requests/{ivy.PlayerId}/approval", null)).EnsureSuccessStatusCode();
        foreach (var player in new[] { eve, fay, gil, hal })
        {
            Assert.Contains(leagueId, await LeagueIdsAsync(player));
        }

        (await CloseAsync(manager, leagueId, [teams])).EnsureSuccessStatusCode();

        // The waiting requests have gone; the decided ones stay.
        Assert.Equal(
            [.. new[] { (hal.PlayerId, LeagueJoinRequestStatus.Rejected), (ivy.PlayerId, LeagueJoinRequestStatus.Approved) }.Order()],
            await JoinRequestsAsync(leagueId));
        // Nobody whose request went is offered it now. Hal, turned down, still sees what became of asking, and Ivy is in it.
        foreach (var player in new[] { eve, fay, gil })
        {
            Assert.DoesNotContain(leagueId, await LeagueIdsAsync(player));
        }
        Assert.Equal(LeagueJoinRequestStatus.Rejected, (await MyLeagueAsync(hal, leagueId)).JoinRequest!.Status);
        Assert.True((await MyLeagueAsync(ivy, leagueId)).Ended);
        // Asking now is refused, alone or with a partner.
        Assert.Equal("league-ended", await ProblemTypeAsync(await AskToJoinAsync(gil, leagueId), HttpStatusCode.Conflict));
        Assert.Equal("league-ended", await ProblemTypeAsync(await AskToJoinAsync(eve, leagueId, fay.PlayerId), HttpStatusCode.Conflict));
        Assert.Equal([.. new[] { hal.PlayerId, ivy.PlayerId }.Order()], (await JoinRequestsAsync(leagueId)).Select(r => r.PlayerId));

        // A request still waiting from before closes deleted them keeps the League on the Player's list, to take back.
        await WaitingJoinRequestAsync(leagueId, gil.PlayerId);
        Assert.Equal(LeagueJoinRequestStatus.Pending, (await MyLeagueAsync(gil, leagueId)).JoinRequest!.Status);
    }

    [Fact]
    public async Task A_close_that_opens_another_Stage_leaves_the_Join_Requests_waiting()
    {
        var (manager, clubId, leagueId, teams) = await DoublesFromJulyAsync(endDate: $"{Year}-08-31");
        var gil = await MemberAsync(manager, clubId, "Gil");
        (await AskToJoinAsync(gil, leagueId)).EnsureSuccessStatusCode();

        (await CloseAsync(manager, leagueId, [teams], start: $"{Year}-08-01", end: $"{Year}-08-31")).EnsureSuccessStatusCode();

        Assert.Equal([(gil.PlayerId, LeagueJoinRequestStatus.Pending)], await JoinRequestsAsync(leagueId));
        Assert.False((await MyLeagueAsync(gil, leagueId)).Ended);
    }
}
