using System.Net;
using System.Net.Http.Json;
using SocialTennis.Api.Features.Clubs.Contracts;
using SocialTennis.Api.Features.Players.Contracts;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// A Player no longer in a League's Club, removed by a manager or gone by themselves: the League's pages close to them,
/// as they are to someone who was never in the Club, while their Team keeps its place, its Games and its Scores. The
/// Club's managers see each such place until the Team withdraws or a new partner takes it, and coming back to the Club
/// opens the pages again.
/// </summary>
public partial class ScoreTests
{
    private static readonly HttpStatusCode[] Seen = [HttpStatusCode.OK, HttpStatusCode.OK, HttpStatusCode.OK, HttpStatusCode.OK];

    private static readonly HttpStatusCode[] NothingThere =
        [HttpStatusCode.NotFound, HttpStatusCode.NotFound, HttpStatusCode.NotFound, HttpStatusCode.NotFound];

    /// <summary>
    /// What a League's Player reads of it, by status: its ladder, one of its Games, their free days this Stage, and who
    /// could stand in for them in that Game.
    /// </summary>
    private static async Task<HttpStatusCode[]> LeagueReadsAsync((HttpClient Client, Guid PlayerId) player, Guid leagueId, Guid gameId) =>
    [
        (await player.Client.GetAsync($"/leagues/{leagueId}/ladder")).StatusCode,
        (await player.Client.GetAsync($"/games/{gameId}")).StatusCode,
        (await player.Client.GetAsync($"/leagues/{leagueId}/players/{player.PlayerId}/availability")).StatusCode,
        (await CandidatesAsync(player.Client, gameId, player.PlayerId)).StatusCode,
    ];

    /// <summary>The Club's Leagues where its manager sees a place held by a Player no longer in it.</summary>
    private static async Task<IReadOnlyList<LeagueWithPlayersGone>> PlacesHeldAsync(HttpClient manager, Guid clubId) =>
        (await manager.GetClubAsync(clubId)).LeaguesWithPlayersGone;

    [Fact]
    public async Task A_Player_removed_from_the_Club_reads_nothing_of_its_League_and_their_Team_keeps_its_place_Games_and_Score()
    {
        var three = await ThreeAsync();
        var una = three.Una;
        (await SubmitAsync(una.Client, three.UnaVic, una.PlayerId, [Set(6, 3)])).EnsureSuccessStatusCode();
        Assert.Equal(Seen, await LeagueReadsAsync(una, three.LeagueId, three.UnaWes));
        var (elsewhereId, elsewhere) = await ClubAsync();
        var outsider = await MemberAsync(elsewhere, elsewhereId, "Out");
        var ladder = await three.Manager.GetStringAsync($"/leagues/{three.LeagueId}/ladder");
        var played = await three.Manager.GetStringAsync($"/games/{three.UnaVic}");
        var vicsLadder = await three.Vic.Client.GetStringAsync($"/leagues/{three.LeagueId}/ladder");

        (await three.Manager.DeleteAsync($"/clubs/{three.ClubId}/members/{una.PlayerId}")).EnsureSuccessStatusCode();

        // Nothing is there for her, as for a Player of another Club: the Game she played neither.
        Assert.Equal(NothingThere, await LeagueReadsAsync(outsider, three.LeagueId, three.UnaWes));
        Assert.Equal(NothingThere, await LeagueReadsAsync(una, three.LeagueId, three.UnaWes));
        Assert.Equal(HttpStatusCode.NotFound, (await una.Client.GetAsync($"/games/{three.UnaVic}")).StatusCode);
        // Her Team keeps its place, its Games and its Score: the manager and Vic read the League as before.
        Assert.Equal(ladder, await three.Manager.GetStringAsync($"/leagues/{three.LeagueId}/ladder"));
        Assert.Equal(played, await three.Manager.GetStringAsync($"/games/{three.UnaVic}"));
        Assert.Equal(vicsLadder, await three.Vic.Client.GetStringAsync($"/leagues/{three.LeagueId}/ladder"));
    }

    [Fact]
    public async Task A_Player_who_left_the_Club_is_refused_the_same_and_coming_back_gives_the_League_back()
    {
        var three = await ThreeAsync();
        var vic = three.Vic;

        (await vic.Client.DeleteAsync($"/players/{vic.PlayerId}/clubs/{three.ClubId}")).EnsureSuccessStatusCode();

        Assert.Equal(NothingThere, await LeagueReadsAsync(vic, three.LeagueId, three.VicWes));
        // Nothing is done from a Game that isn't there for him.
        Assert.Equal(HttpStatusCode.NotFound, (await SubmitAsync(vic.Client, three.VicWes, vic.PlayerId, [Set(6, 2)])).StatusCode);
        // Asking to come back isn't enough: it's his again once a manager lets him in.
        (await factory.AskToJoinAsync(vic.Client, three.ClubId, vic.PlayerId)).EnsureSuccessStatusCode();
        Assert.Equal(NothingThere, await LeagueReadsAsync(vic, three.LeagueId, three.VicWes));
        (await three.Manager.PutAsync($"/clubs/{three.ClubId}/members/{vic.PlayerId}/approval", null)).EnsureSuccessStatusCode();
        Assert.Equal(Seen, await LeagueReadsAsync(vic, three.LeagueId, three.VicWes));
    }

    [Fact]
    public async Task No_withdrawal_is_asked_for_or_taken_back_as_a_Player_no_longer_in_the_Club()
    {
        var three = await ThreeAsync();
        var (una, vic) = (three.Una, three.Vic);
        (await AskToWithdrawAsync(una, three.LeagueId)).EnsureSuccessStatusCode();

        (await una.Client.DeleteAsync($"/players/{una.PlayerId}/clubs/{three.ClubId}")).EnsureSuccessStatusCode();
        (await three.Manager.DeleteAsync($"/clubs/{three.ClubId}/members/{vic.PlayerId}")).EnsureSuccessStatusCode();

        // Una's request still waits on the manager: she can't take it back, and Vic can't ask.
        Assert.Equal(HttpStatusCode.NotFound, (await una.Client.DeleteAsync($"/leagues/{three.LeagueId}/players/{una.PlayerId}/withdrawal")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await AskToWithdrawAsync(vic, three.LeagueId)).StatusCode);
        Assert.Equal(una.PlayerId, Assert.Single((await LeagueAsync(three.Manager, three.LeagueId)).WithdrawalRequests).PlayerId);

        // Back in the Club, Vic asks, and takes it back.
        (await factory.AskToJoinAsync(vic.Client, three.ClubId, vic.PlayerId)).EnsureSuccessStatusCode();
        (await three.Manager.PutAsync($"/clubs/{three.ClubId}/members/{vic.PlayerId}/approval", null)).EnsureSuccessStatusCode();
        (await AskToWithdrawAsync(vic, three.LeagueId)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.NoContent, (await vic.Client.DeleteAsync($"/leagues/{three.LeagueId}/players/{vic.PlayerId}/withdrawal")).StatusCode);
    }

    [Fact]
    public async Task No_tie_is_marked_as_a_Player_no_longer_in_the_Club()
    {
        var (manager, leagueId, players, teams, _) = await LevelForLastAsync();
        var clubId = (await LeagueAsync(manager, leagueId)).ClubId;

        (await manager.DeleteAsync($"/clubs/{clubId}/members/{players[2].PlayerId}")).EnsureSuccessStatusCode();

        // Cat is level for last with Bob and Dan, and gone from the Club: the tie is theirs to mark, not hers.
        Assert.Equal(HttpStatusCode.NotFound, (await MarkAsync(players[2], leagueId, 1, "Down", teams[1])).StatusCode);
        Assert.Null((await LadderOfAsync(manager, leagueId)).Divisions[0].PlayersTies.Single().Mark);
        (await MarkAsync(players[3], leagueId, 1, "Down", teams[1])).EnsureSuccessStatusCode();
    }

    [Fact]
    public async Task The_Clubs_managers_see_each_place_held_by_a_Player_no_longer_in_it_until_they_come_back_or_the_Team_withdraws()
    {
        var three = await ThreeAsync();
        Assert.Empty(await PlacesHeldAsync(three.Manager, three.ClubId));

        (await three.Manager.DeleteAsync($"/clubs/{three.ClubId}/members/{three.Vic.PlayerId}")).EnsureSuccessStatusCode();
        (await three.Una.Client.DeleteAsync($"/players/{three.Una.PlayerId}/clubs/{three.ClubId}")).EnsureSuccessStatusCode();

        var held = Assert.Single(await PlacesHeldAsync(three.Manager, three.ClubId));
        Assert.Equal((three.LeagueId, "Summer SinglesMixed"), (held.Id, held.Name));
        Assert.Equal(["Una", "Vic"], held.Players);

        // Una comes back, and Vic's Team withdraws: it stays on the ladder until the close, but it's settled.
        (await factory.AskToJoinAsync(three.Una.Client, three.ClubId, three.Una.PlayerId)).EnsureSuccessStatusCode();
        (await three.Manager.PutAsync($"/clubs/{three.ClubId}/members/{three.Una.PlayerId}/approval", null)).EnsureSuccessStatusCode();
        Assert.Equal(["Vic"], Assert.Single(await PlacesHeldAsync(three.Manager, three.ClubId)).Players);
        var vicTeam = TeamOf(await LeagueAsync(three.Manager, three.LeagueId), three.Vic.PlayerId);
        (await three.Manager.PutAsync($"/leagues/{three.LeagueId}/teams/{vicTeam}/withdrawal", null)).EnsureSuccessStatusCode();

        Assert.Empty(await PlacesHeldAsync(three.Manager, three.ClubId));
    }

    [Fact]
    public async Task A_new_partner_in_the_place_of_one_no_longer_in_the_Club_settles_it()
    {
        var league = await SwapDoublesAsync();
        var (ann, bob, gus) = (league.Players["Ann"], league.Players["Bob"], league.Players["Gus"]);

        (await league.Manager.DeleteAsync($"/clubs/{league.ClubId}/members/{bob.PlayerId}")).EnsureSuccessStatusCode();

        Assert.Equal(["Bob"], Assert.Single(await PlacesHeldAsync(league.Manager, league.ClubId)).Players);
        // Ann, still in the Club, sees her League; Bob doesn't.
        Assert.Equal(HttpStatusCode.OK, (await ann.Client.GetAsync($"/leagues/{league.LeagueId}/ladder")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await bob.Client.GetAsync($"/leagues/{league.LeagueId}/ladder")).StatusCode);

        (await SwapAsync(league.Manager, league.LeagueId, league.AnnBob, bob.PlayerId, gus.PlayerId)).EnsureSuccessStatusCode();

        Assert.Empty(await PlacesHeldAsync(league.Manager, league.ClubId));
    }

    [Fact]
    public async Task Only_a_place_on_a_ladder_under_way_is_listed_not_in_a_League_before_its_start_or_after_its_end()
    {
        var (clubId, manager) = await ClubAsync();
        var una = await MemberAsync(manager, clubId, "Una");
        async Task<Guid> LeagueWithUnaAsync(bool start, string? endDate = null)
        {
            var leagueId = await NewLeagueAsync(manager, clubId, OneSetOf6, endDate: endDate);
            (await manager.PutAsync($"/leagues/{leagueId}/participants/{una.PlayerId}", null)).EnsureSuccessStatusCode();
            var other = await ParticipantAsync(manager, clubId, leagueId, "Other");
            if (start)
            {
                var teams = await LeagueAsync(manager, leagueId);
                await StartAsync(manager, leagueId, [TeamOf(teams, una.PlayerId), TeamOf(teams, other.PlayerId)]);
            }

            return leagueId;
        }

        var underWay = await LeagueWithUnaAsync(start: true);
        await LeagueWithUnaAsync(start: false);
        var ended = await LeagueWithUnaAsync(start: true, endDate: $"{Year}-07-31");
        var ladder = await LadderOfAsync(manager, ended);
        (await VoidAsync(manager, ladder.Divisions.Single().Games.Single().Id)).EnsureSuccessStatusCode();
        (await CloseAsync(manager, ended, [[.. ladder.Divisions.Single().Standings.Select(s => s.TeamId)]])).EnsureSuccessStatusCode();

        (await manager.DeleteAsync($"/clubs/{clubId}/members/{una.PlayerId}")).EnsureSuccessStatusCode();

        Assert.Equal([underWay], (await PlacesHeldAsync(manager, clubId)).Select(l => l.Id));
    }

    [Fact]
    public async Task The_places_held_are_listed_latest_League_first_and_its_Players_A_to_Z()
    {
        var (clubId, manager) = await ClubAsync();
        var vic = await MemberAsync(manager, clubId, "Vic");
        var una = await MemberAsync(manager, clubId, "Una");
        async Task<Guid> LeagueFromAsync(string startDate, params (HttpClient Client, Guid PlayerId)[] players)
        {
            var leagueId = await NewLeagueAsync(manager, clubId, OneSetOf6, startDate: startDate);
            foreach (var player in players)
            {
                (await manager.PutAsync($"/leagues/{leagueId}/participants/{player.PlayerId}", null)).EnsureSuccessStatusCode();
            }

            var other = await ParticipantAsync(manager, clubId, leagueId, "Other");
            var teams = await LeagueAsync(manager, leagueId);
            await StartAsync(manager, leagueId, [.. players.Append(other).Select(p => TeamOf(teams, p.PlayerId))]);
            return leagueId;
        }

        // Made in the other order from the one listed: the earlier League first, and Vic before Una.
        var earlier = await LeagueFromAsync($"{Year}-06-01", una);
        var later = await LeagueFromAsync($"{Year}-07-01", vic, una);

        (await manager.DeleteAsync($"/clubs/{clubId}/members/{vic.PlayerId}")).EnsureSuccessStatusCode();
        (await manager.DeleteAsync($"/clubs/{clubId}/members/{una.PlayerId}")).EnsureSuccessStatusCode();

        Assert.Equal(
            [(later, "Una, Vic"), (earlier, "Una")],
            (await PlacesHeldAsync(manager, clubId)).Select(l => (l.Id, string.Join(", ", l.Players))));
    }

    [Fact]
    public async Task A_User_acts_only_as_their_Players_still_in_the_Club_not_one_who_has_left_it()
    {
        var (clubId, manager) = await ClubAsync();
        var leagueId = await NewLeagueAsync(manager, clubId, OneSetOf6);
        var una = await ParticipantAsync(manager, clubId, leagueId, "Una");
        // Kid, a second Player of Una's User: let in at once, as she's in the Club already.
        var created = await una.Client.PostAsJsonAsync("/players", new { name = "Kid" });
        (HttpClient Client, Guid PlayerId) kid = (una.Client, (await created.Content.ReadFromJsonAsync<CreatePlayerResponse>())!.Id);
        (await factory.AskToJoinAsync(una.Client, clubId, kid.PlayerId)).EnsureSuccessStatusCode();
        (await manager.PutAsync($"/leagues/{leagueId}/participants/{kid.PlayerId}", null)).EnsureSuccessStatusCode();
        var vic = await ParticipantAsync(manager, clubId, leagueId, "Vic");
        var league = await LeagueAsync(manager, leagueId);
        var (unaTeam, kidTeam, vicTeam) = (TeamOf(league, una.PlayerId), TeamOf(league, kid.PlayerId), TeamOf(league, vic.PlayerId));
        await StartAsync(manager, leagueId, [unaTeam, kidTeam, vicTeam]);
        var games = (await LadderOfAsync(manager, leagueId)).Divisions.Single().Games;
        Guid Between(Guid first, Guid second) => games.Single(g => g.FirstTeamId == first && g.SecondTeamId == second).Id;
        var (unaKid, kidVic) = (Between(unaTeam, kidTeam), Between(kidTeam, vicTeam));
        (await SubmitAsync(una.Client, unaKid, una.PlayerId, [Set(6, 3)])).EnsureSuccessStatusCode();
        var version = (await GameAsync(una.Client, unaKid)).Score!.Version;

        (await manager.DeleteAsync($"/clubs/{clubId}/members/{kid.PlayerId}")).EnsureSuccessStatusCode();

        // Una still reads her League's Games, but Kid plays in none of them for her, and nothing is offered as Kid.
        Assert.Equal("not-in-game", await ProblemTypeAsync(await SubmitAsync(una.Client, kidVic, kid.PlayerId, [Set(6, 2)]), HttpStatusCode.Forbidden));
        Assert.Equal("not-in-game", await ProblemTypeAsync(await ArrangeAsync(kid, kidVic, Day(7, 20)), HttpStatusCode.Forbidden));
        Assert.Equal("not-on-side", await ProblemTypeAsync(await CandidatesAsync(una.Client, kidVic, kid.PlayerId), HttpStatusCode.Forbidden));
        Assert.Equal(
            "not-in-game",
            await ProblemTypeAsync(await CorrectAsync(una.Client, unaKid, kid.PlayerId, version, [Set(6, 4)]), HttpStatusCode.Forbidden));
        var kids = await GameAsync(una.Client, kidVic);
        Assert.Equal((0, 0, false), (kids.YourPlayerIds.Count, kids.YourRegularPlayerIds.Count, kids.CanNameSubstitutes));
        Assert.Equal([una.PlayerId], (await GameAsync(una.Client, unaKid)).YourPlayerIds);
        // As Una, as before.
        (await CorrectAsync(una.Client, unaKid, una.PlayerId, version, [Set(6, 4)])).EnsureSuccessStatusCode();
    }

    [Fact]
    public async Task A_manager_acts_as_their_own_Player_only_while_it_is_in_the_Club()
    {
        var (clubId, manager) = await ClubAsync();
        var leagueId = await NewLeagueAsync(manager, clubId, OneSetOf6);
        // Mo, the manager's own Player, plays in the League.
        var created = await manager.PostAsJsonAsync("/players", new { name = "Mo" });
        (HttpClient Client, Guid PlayerId) mo = (manager, (await created.Content.ReadFromJsonAsync<CreatePlayerResponse>())!.Id);
        (await factory.AskToJoinAsync(manager, clubId, mo.PlayerId)).EnsureSuccessStatusCode();
        (await manager.PutAsync($"/clubs/{clubId}/members/{mo.PlayerId}/approval", null)).EnsureSuccessStatusCode();
        (await manager.PutAsync($"/leagues/{leagueId}/participants/{mo.PlayerId}", null)).EnsureSuccessStatusCode();
        var vic = await ParticipantAsync(manager, clubId, leagueId, "Vic");
        var league = await LeagueAsync(manager, leagueId);
        await StartAsync(manager, leagueId, [TeamOf(league, mo.PlayerId), TeamOf(league, vic.PlayerId)]);
        var gameId = (await LadderOfAsync(manager, leagueId)).Divisions.Single().Games.Single().Id;
        (await ArrangeAsync(mo, gameId, Day(7, 20))).EnsureSuccessStatusCode();

        (await manager.DeleteAsync($"/players/{mo.PlayerId}/clubs/{clubId}")).EnsureSuccessStatusCode();

        // Still the manager: they see the Game and run it, but nothing is done as Mo.
        var game = await GameAsync(manager, gameId);
        Assert.Equal((0, true, true), (game.YourPlayerIds.Count, game.CanManage, game.CanNameSubstitutes));
        Assert.Equal("not-in-game", await ProblemTypeAsync(await SubmitAsync(manager, gameId, mo.PlayerId, [Set(6, 2)]), HttpStatusCode.Forbidden));
        Assert.Equal("not-in-game", await ProblemTypeAsync(await ArrangeAsync(mo, gameId, Day(7, 21)), HttpStatusCode.Forbidden));
        Assert.Equal("not-on-side", await ProblemTypeAsync(await CandidatesAsync(manager, gameId, mo.PlayerId), HttpStatusCode.Forbidden));
        // As the manager, with no Player named, as before.
        Assert.Equal(HttpStatusCode.OK, (await CandidatesAsync(manager, gameId, null)).StatusCode);
    }
}
