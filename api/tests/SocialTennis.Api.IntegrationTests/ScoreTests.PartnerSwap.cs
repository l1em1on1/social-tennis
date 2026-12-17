using System.Net;
using System.Net.Http.Json;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Games.Contracts;
using SocialTennis.Api.Features.Leagues.Contracts;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// The partner swap: when one Player of a doubles Team leaves and the
/// other stays, the Manager swaps in a new partner, now or at the close. It's the same Team: its place and results
/// stay, Games already scored keep who played them, and the Player who left leaves the League.
/// </summary>
public partial class ScoreTests
{
    /// <summary>A started doubles League of three Teams in one Division (Ann &amp; Bob, Cat &amp; Dan, Eve &amp; Fay), and Gus in the Club only.</summary>
    private sealed record SwapLeague(
        HttpClient Manager,
        Guid ClubId,
        Guid LeagueId,
        Dictionary<string, (HttpClient Client, Guid PlayerId)> Players,
        Guid AnnBob,
        Guid CatDan,
        Guid EveFay);

    private async Task<SwapLeague> SwapDoublesAsync(bool substitutesAllowed = true, string? endDate = null, string stageRoll = "Manual")
    {
        var (clubId, manager) = await ClubAsync();
        var leagueId = await NewLeagueAsync(manager, clubId, OneSetOf6, "DoublesMix", endDate, stageRoll);
        if (!substitutesAllowed)
        {
            (await manager.PutAsJsonAsync($"/leagues/{leagueId}/substitutes", new { allowed = false })).EnsureSuccessStatusCode();
        }

        var players = new Dictionary<string, (HttpClient Client, Guid PlayerId)>();
        foreach (var name in new[] { "Ann", "Bob", "Cat", "Dan", "Eve", "Fay" })
        {
            players[name] = await ParticipantAsync(manager, clubId, leagueId, name);
        }

        players["Gus"] = await MemberAsync(manager, clubId, "Gus");
        var teams = new List<Guid>();
        foreach (var (first, second) in new[] { ("Ann", "Bob"), ("Cat", "Dan"), ("Eve", "Fay") })
        {
            var paired = await manager.PostAsJsonAsync(
                $"/leagues/{leagueId}/teams", new { firstPlayerId = players[first].PlayerId, secondPlayerId = players[second].PlayerId });
            teams.Add((await paired.Content.ReadFromJsonAsync<PairTeamResponse>())!.Id);
        }

        await StartAsync(manager, leagueId, [.. teams]);
        return new SwapLeague(manager, clubId, leagueId, players, teams[0], teams[1], teams[2]);
    }

    private static Task<HttpResponseMessage> SwapAsync(HttpClient client, Guid leagueId, Guid teamId, Guid leaving, Guid newPartner) =>
        client.PutAsJsonAsync($"/leagues/{leagueId}/teams/{teamId}/partner", new { leavingPlayerId = leaving, newPlayerId = newPartner });

    private static Task<HttpResponseMessage> LeavingAtCloseAsync(HttpClient client, Guid leagueId, Guid teamId, Guid leaving) =>
        client.PutAsJsonAsync($"/leagues/{leagueId}/teams/{teamId}/leaving", new { playerId = leaving });

    private static Task<HttpResponseMessage> TakeBackLeavingAsync(HttpClient client, Guid leagueId, Guid teamId) =>
        client.DeleteAsync($"/leagues/{leagueId}/teams/{teamId}/leaving");

    /// <summary>The Game between two Teams, in the League's one Division.</summary>
    private static async Task<LadderGame> GameBetweenAsync(SwapLeague league, Guid first, Guid second) =>
        (await LadderOfAsync(league.Manager, league.LeagueId)).Divisions.Single().Games
            .Single(g => new[] { g.FirstTeamId, g.SecondTeamId }.Order().SequenceEqual(new[] { first, second }.Order()));

    [Fact]
    public async Task A_Manager_swaps_in_a_new_partner_who_plays_the_Teams_remaining_Games_and_the_one_who_left_leaves_the_League()
    {
        var league = await SwapDoublesAsync();
        var (ann, bob, gus) = (league.Players["Ann"], league.Players["Bob"], league.Players["Gus"]);
        var played = await GameBetweenAsync(league, league.AnnBob, league.CatDan);
        var toPlay = await GameBetweenAsync(league, league.AnnBob, league.EveFay);
        (await SubmitAsync(bob.Client, played.Id, bob.PlayerId, [Set(6, 3)])).EnsureSuccessStatusCode();
        // A sub named for Bob in a Game not yet played goes with him: the new partner plays.
        var sam = await MemberAsync(league.Manager, league.ClubId, "Sam");
        (await NameAsync(ann.Client, toPlay.Id, bob.PlayerId, ann.PlayerId, sam.PlayerId)).EnsureSuccessStatusCode();

        var swapped = await SwapAsync(league.Manager, league.LeagueId, league.AnnBob, bob.PlayerId, gus.PlayerId);

        Assert.Equal(HttpStatusCode.NoContent, swapped.StatusCode);
        // The same Team, in the same place, with its result: now Ann and Gus.
        var ladder = await LadderOfAsync(league.Manager, league.LeagueId);
        var team = ladder.Divisions.Single().Competitors.Single(c => c.TeamId == league.AnnBob);
        Assert.Equal(["Ann", "Gus"], team.Players.Select(p => p.Name).Order());
        Assert.Equal(1, ladder.Divisions.Single().Competitors.Single(c => c.TeamId == league.AnnBob).Position);
        Assert.Equal(1, ladder.Divisions.Single().Standings.Single(s => s.TeamId == league.AnnBob).Won);
        // The Game already played keeps who played it, on the ladder and on the Match screen.
        var playedNow = ladder.Divisions.Single().Games.Single(g => g.Id == played.Id);
        Assert.Equal(["Ann", "Bob"], playedNow.Regulars![playedNow.FirstTeamId == league.AnnBob ? 0 : 1].Order());
        Assert.Equal(
            ["Ann", "Bob"],
            (await GameAsync(ann.Client, played.Id)).Sides.Single(s => s.TeamId == league.AnnBob).Players.Select(p => p.Name).Order());
        Assert.Null(ladder.Divisions.Single().Games.Single(g => g.Id == toPlay.Id).Regulars);
        // The Game still to play is Gus's, and Bob's sub is gone.
        var next = await GameAsync(gus.Client, toPlay.Id);
        Assert.Equal([gus.PlayerId], next.YourPlayerIds);
        Assert.Empty(next.Substitutes);
        Assert.Equal(["Ann", "Gus"], next.Sides.Single(s => s.TeamId == league.AnnBob).Players.Select(p => p.Name).Order());
        // Gus is in the League now; Bob isn't.
        var managed = await LeagueAsync(league.Manager, league.LeagueId);
        Assert.Contains(managed.Participants, p => p.PlayerId == gus.PlayerId && p.TeamId == league.AnnBob);
        Assert.DoesNotContain(managed.Participants, p => p.PlayerId == bob.PlayerId);
        Assert.Empty((await HomeAsync(bob.Client, bob.PlayerId)).Leagues);
        // Bob still sees the Game he played, through the record of who played it; the Game still to play isn't his.
        Assert.Equal(HttpStatusCode.OK, (await bob.Client.GetAsync($"/games/{played.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await bob.Client.GetAsync($"/games/{toPlay.Id}")).StatusCode);
        // Gus's Home has the Team's Game to play, not the one Bob played; Ann's has both.
        Assert.Equal([toPlay.Id], (await HomeAsync(gus.Client, gus.PlayerId)).Leagues.Single().Games.Select(g => g.GameId));
        var annHome = (await HomeAsync(ann.Client, ann.PlayerId)).Leagues.Single().Games;
        Assert.Equal(2, annHome.Count);
        // The Game she played names Bob as her partner, as it was played; the one still to play, Gus.
        var annPlayed = annHome.Single(g => g.GameId == played.Id);
        Assert.Equal(["Bob"], annPlayed.Partners);
        Assert.Equal(["Cat", "Dan"], annPlayed.Opponents.Order());
        Assert.Equal(["Gus"], annHome.Single(g => g.GameId == toPlay.Id).Partners);
        // Gus enters its score.
        Assert.Equal(HttpStatusCode.NoContent, (await SubmitAsync(gus.Client, toPlay.Id, gus.PlayerId, [Set(6, 4)])).StatusCode);
    }

    [Fact]
    public async Task A_swap_settles_the_Teams_request_to_leave_and_neither_partner_sees_the_Teams_old_requests()
    {
        var league = await SwapDoublesAsync();
        var (ann, bob, gus) = (league.Players["Ann"], league.Players["Bob"], league.Players["Gus"]);
        // Bob asked once, and was kept in; then he asks again.
        (await AskToWithdrawAsync(bob, league.LeagueId)).EnsureSuccessStatusCode();
        var first = (await LeagueAsync(league.Manager, league.LeagueId)).WithdrawalRequests.Single();
        (await DecideAsync(league.Manager, league.LeagueId, first.Id, accept: false)).EnsureSuccessStatusCode();
        (await AskToWithdrawAsync(bob, league.LeagueId)).EnsureSuccessStatusCode();
        Assert.Equal(WithdrawalStatus.Pending, (await MyWithdrawalAsync(ann, league.LeagueId))!.Status);

        (await SwapAsync(league.Manager, league.LeagueId, league.AnnBob, bob.PlayerId, gus.PlayerId)).EnsureSuccessStatusCode();

        Assert.Null(await MyWithdrawalAsync(ann, league.LeagueId));
        Assert.Null(await MyWithdrawalAsync(gus, league.LeagueId));
        Assert.Empty((await LeagueAsync(league.Manager, league.LeagueId)).WithdrawalRequests);
    }

    [Fact]
    public async Task A_new_partner_is_a_Club_member_not_in_a_Team_of_the_League()
    {
        var league = await SwapDoublesAsync();
        var (bob, cat, gus) = (league.Players["Bob"], league.Players["Cat"], league.Players["Gus"]);
        var swap = (Guid leaving, Guid newPartner) => SwapAsync(league.Manager, league.LeagueId, league.AnnBob, leaving, newPartner);

        // In a Team already, on the ladder or off it.
        Assert.Equal("in-a-team", await ProblemTypeAsync(await swap(bob.PlayerId, cat.PlayerId), HttpStatusCode.Conflict));
        // Not a member of the League's Club.
        var (otherClub, otherManager) = await ClubAsync();
        var stranger = await MemberAsync(otherManager, otherClub, "Zed");
        Assert.Equal("not-a-club-member", await ProblemTypeAsync(await swap(bob.PlayerId, stranger.PlayerId), HttpStatusCode.Conflict));
        // The one leaving must be in the Team, and the new partner someone else.
        Assert.True((await ErrorsAsync(await swap(cat.PlayerId, gus.PlayerId))).ContainsKey("leavingPlayerId"));
        Assert.True((await ErrorsAsync(await swap(bob.PlayerId, league.Players["Ann"].PlayerId))).ContainsKey("newPlayerId"));
        // Already standing in against the Team in a Game it has to play.
        var toPlay = await GameBetweenAsync(league, league.AnnBob, league.EveFay);
        (await NameAsync(league.Players["Eve"].Client, toPlay.Id, league.Players["Eve"].PlayerId, league.Players["Eve"].PlayerId, gus.PlayerId))
            .EnsureSuccessStatusCode();
        Assert.Equal("already-in-game", await ProblemTypeAsync(await swap(bob.PlayerId, gus.PlayerId), HttpStatusCode.Conflict));
        // In a request to join the League, asking or named as the partner: the Manager decides it first.
        var ivy = await MemberAsync(league.Manager, league.ClubId, "Ivy");
        var jen = await MemberAsync(league.Manager, league.ClubId, "Jen");
        (await ivy.Client.PostAsJsonAsync($"/leagues/{league.LeagueId}/join-requests/{ivy.PlayerId}", new { partnerId = jen.PlayerId }))
            .EnsureSuccessStatusCode();
        Assert.Equal("in-a-request", await ProblemTypeAsync(await swap(bob.PlayerId, ivy.PlayerId), HttpStatusCode.Conflict));
        Assert.Equal("in-a-request", await ProblemTypeAsync(await swap(bob.PlayerId, jen.PlayerId), HttpStatusCode.Conflict));
        // An unpaired Player in the League can be the new partner.
        var hal = await ParticipantAsync(league.Manager, league.ClubId, league.LeagueId, "Hal");
        Assert.Equal(HttpStatusCode.NoContent, (await swap(bob.PlayerId, hal.PlayerId)).StatusCode);
    }

    [Fact]
    public async Task Only_a_doubles_Team_on_the_running_ladder_swaps_a_partner()
    {
        var singles = await SinglesAsync(OneSetOf6);
        var sam = await MemberAsync(singles.Manager, singles.ClubId, "Sam");
        var league = await LeagueAsync(singles.Manager, singles.LeagueId);
        Assert.Equal(
            "not-doubles",
            await ProblemTypeAsync(
                await SwapAsync(singles.Manager, singles.LeagueId, TeamOf(league, singles.Una.PlayerId), singles.Una.PlayerId, sam.PlayerId),
                HttpStatusCode.Conflict));

        var doubles = await SwapDoublesAsync();
        (await doubles.Manager.PutAsync($"/leagues/{doubles.LeagueId}/teams/{doubles.EveFay}/withdrawal", null)).EnsureSuccessStatusCode();
        Assert.Equal(
            "already-withdrawn",
            await ProblemTypeAsync(
                await SwapAsync(doubles.Manager, doubles.LeagueId, doubles.EveFay, doubles.Players["Fay"].PlayerId, doubles.Players["Gus"].PlayerId),
                HttpStatusCode.Conflict));
        // Only the League's Manager: a Player in the Team can't.
        Assert.Equal(
            HttpStatusCode.Forbidden,
            (await SwapAsync(doubles.Players["Ann"].Client, doubles.LeagueId, doubles.AnnBob, doubles.Players["Bob"].PlayerId, doubles.Players["Gus"].PlayerId)).StatusCode);
    }

    [Fact]
    public async Task Home_gives_each_League_its_own_ladder_when_the_Player_is_in_several()
    {
        // One League with a Game scored and a partner leaving at the close; another, in the same Club, with neither.
        var first = await SwapDoublesAsync();
        var (ann, bob, cat, gus) = (first.Players["Ann"], first.Players["Bob"], first.Players["Cat"], first.Players["Gus"]);
        (await AskToWithdrawAsync(bob, first.LeagueId)).EnsureSuccessStatusCode();
        (await LeavingAtCloseAsync(first.Manager, first.LeagueId, first.AnnBob, bob.PlayerId)).EnsureSuccessStatusCode();
        var scored = await GameBetweenAsync(first, first.CatDan, first.EveFay);
        (await RecordAsync(first.Manager, scored.Id, [Set(6, 3)])).EnsureSuccessStatusCode();
        var second = await NewLeagueAsync(first.Manager, first.ClubId, OneSetOf6, "DoublesMix");
        var pairs = new List<Guid>();
        foreach (var (one, other) in new[] { (ann, cat), (first.Players["Eve"], gus) })
        {
            (await first.Manager.PutAsync($"/leagues/{second}/participants/{one.PlayerId}", null)).EnsureSuccessStatusCode();
            (await first.Manager.PutAsync($"/leagues/{second}/participants/{other.PlayerId}", null)).EnsureSuccessStatusCode();
            var paired = await first.Manager.PostAsJsonAsync(
                $"/leagues/{second}/teams", new { firstPlayerId = one.PlayerId, secondPlayerId = other.PlayerId });
            pairs.Add((await paired.Content.ReadFromJsonAsync<PairTeamResponse>())!.Id);
        }

        await StartAsync(first.Manager, second, [.. pairs]);

        var home = (await ann.Client.GetFromJsonAsync<GetPlayerGamesResponse>($"/players/{ann.PlayerId}/games"))!.Leagues;
        Assert.Equal(2, home.Count);
        foreach (var (leagueId, unscored, leaving) in new[] { (first.LeagueId, 2, 1), (second, 1, 0) })
        {
            var league = home.Single(l => l.LeagueId == leagueId);
            var ladder = await LadderOfAsync(ann.Client, leagueId);
            Assert.Equal((unscored, leaving), (league.UnscoredGames, league.PartnersLeaving));
            Assert.Equal((ladder.Awaiting.UnscoredGameIds.Count, ladder.Awaiting.PartnersLeaving.Count), (league.UnscoredGames, league.PartnersLeaving));
            var annsTeam = leagueId == first.LeagueId ? first.AnnBob : pairs[0];
            Assert.Equal(
                ladder.Divisions.Single().Games.Where(g => g.FirstTeamId == annsTeam || g.SecondTeamId == annsTeam).Select(g => g.Id).Order(),
                league.Games.Select(g => g.GameId).Order());
        }
    }

    [Fact]
    public async Task A_partner_leaving_at_the_close_holds_the_close_until_the_Manager_names_the_new_partner()
    {
        var league = await SwapDoublesAsync();
        var (ann, bob, gus) = (league.Players["Ann"], league.Players["Bob"], league.Players["Gus"]);
        (await AskToWithdrawAsync(bob, league.LeagueId)).EnsureSuccessStatusCode();

        var leaving = await LeavingAtCloseAsync(league.Manager, league.LeagueId, league.AnnBob, bob.PlayerId);

        Assert.Equal(HttpStatusCode.NoContent, leaving.StatusCode);
        // Both partners see it; the Team plays on with subs until the close.
        Assert.Equal(WithdrawalStatus.PartnerLeaving, (await MyWithdrawalAsync(ann, league.LeagueId))!.Status);
        Assert.Equal(WithdrawalStatus.PartnerLeaving, (await MyWithdrawalAsync(bob, league.LeagueId))!.Status);
        Assert.Equal([league.AnnBob], (await LadderOfAsync(ann.Client, league.LeagueId)).Awaiting.PartnersLeaving);
        // Every Game scored: the close still waits for the new partner.
        foreach (var game in (await LadderOfAsync(league.Manager, league.LeagueId)).Divisions.Single().Games)
        {
            (await RecordAsync(league.Manager, game.Id, [Set(6, 2)])).EnsureSuccessStatusCode();
        }

        var screen = await CloseScreenAsync(league.Manager, league.LeagueId);
        Assert.Equal([league.AnnBob], screen.Awaiting.PartnersLeaving);
        var order = Order([.. screen.Divisions.Single().Standings.Select(s => s.TeamId)]);
        var (start, end) = ($"{screen.NextStage!.StartDate:yyyy-MM-dd}", $"{screen.NextStage.EndDate:yyyy-MM-dd}");
        Assert.Equal(
            "partner-leaving",
            await ProblemTypeAsync(await CloseAsync(league.Manager, league.LeagueId, order, start: start, end: end), HttpStatusCode.Conflict));

        // Naming the new partner settles it, and the close goes ahead with Ann and Gus in the Team's place.
        (await SwapAsync(league.Manager, league.LeagueId, league.AnnBob, bob.PlayerId, gus.PlayerId)).EnsureSuccessStatusCode();
        Assert.Empty((await LadderOfAsync(ann.Client, league.LeagueId)).Awaiting.PartnersLeaving);
        Assert.Equal(HttpStatusCode.NoContent, (await CloseAsync(league.Manager, league.LeagueId, order, start: start, end: end)).StatusCode);
        var stage2 = await LadderOfAsync(gus.Client, league.LeagueId);
        Assert.Equal(["Ann", "Gus"], stage2.Divisions.Single().Competitors.Single(c => c.TeamId == league.AnnBob).Players.Select(p => p.Name).Order());
    }

    [Fact]
    public async Task With_subs_off_a_partner_cant_leave_at_the_close_and_a_Team_withdrawn_instead_doesnt_hold_it()
    {
        var off = await SwapDoublesAsync(substitutesAllowed: false);
        Assert.Equal(
            "substitutes-off",
            await ProblemTypeAsync(
                await LeavingAtCloseAsync(off.Manager, off.LeagueId, off.AnnBob, off.Players["Bob"].PlayerId), HttpStatusCode.Conflict));

        var league = await SwapDoublesAsync();
        var bob = league.Players["Bob"];
        (await LeavingAtCloseAsync(league.Manager, league.LeagueId, league.AnnBob, bob.PlayerId)).EnsureSuccessStatusCode();
        // The Manager withdraws the Team instead: it no longer waits for a partner.
        (await league.Manager.PutAsync($"/leagues/{league.LeagueId}/teams/{league.AnnBob}/withdrawal", null)).EnsureSuccessStatusCode();

        Assert.Empty((await LadderOfAsync(league.Manager, league.LeagueId)).Awaiting.PartnersLeaving);
        Assert.Equal(WithdrawalStatus.Accepted, (await MyWithdrawalAsync(bob, league.LeagueId))!.Status);
    }

    [Fact]
    public async Task A_swap_takes_out_the_Player_who_asked_to_leave_or_leaves_at_the_close_not_their_partner()
    {
        var league = await SwapDoublesAsync();
        var (ann, bob, gus) = (league.Players["Ann"], league.Players["Bob"], league.Players["Gus"]);
        (await AskToWithdrawAsync(ann, league.LeagueId)).EnsureSuccessStatusCode();

        // Ann asked: swapping Bob out would close her request undecided, and keep her in.
        Assert.Equal(
            "not-the-asker",
            await ProblemTypeAsync(await SwapAsync(league.Manager, league.LeagueId, league.AnnBob, bob.PlayerId, gus.PlayerId), HttpStatusCode.Conflict));
        Assert.Equal(WithdrawalStatus.Pending, (await MyWithdrawalAsync(ann, league.LeagueId))!.Status);
        // Ann leaves at the close: the same.
        (await LeavingAtCloseAsync(league.Manager, league.LeagueId, league.AnnBob, ann.PlayerId)).EnsureSuccessStatusCode();
        Assert.Equal(
            "already-leaving",
            await ProblemTypeAsync(await SwapAsync(league.Manager, league.LeagueId, league.AnnBob, bob.PlayerId, gus.PlayerId), HttpStatusCode.Conflict));

        Assert.Equal(HttpStatusCode.NoContent, (await SwapAsync(league.Manager, league.LeagueId, league.AnnBob, ann.PlayerId, gus.PlayerId)).StatusCode);
        Assert.Null(await MyWithdrawalAsync(bob, league.LeagueId));
    }

    [Fact]
    public async Task A_Game_marked_not_played_is_still_one_to_play_as_it_may_be_played_after_all()
    {
        var league = await SwapDoublesAsync();
        var (ann, bob, cat, gus) = (league.Players["Ann"], league.Players["Bob"], league.Players["Cat"], league.Players["Gus"]);
        var withCatDan = await GameBetweenAsync(league, league.AnnBob, league.CatDan);
        var withEveFay = await GameBetweenAsync(league, league.AnnBob, league.EveFay);
        // Gus stands in for Cat against the Team, and Sam for Bob; then both Games are marked not played.
        (await NameAsync(cat.Client, withCatDan.Id, cat.PlayerId, cat.PlayerId, gus.PlayerId)).EnsureSuccessStatusCode();
        var sam = await MemberAsync(league.Manager, league.ClubId, "Sam");
        (await NameAsync(ann.Client, withEveFay.Id, bob.PlayerId, ann.PlayerId, sam.PlayerId)).EnsureSuccessStatusCode();
        (await VoidAsync(league.Manager, withCatDan.Id)).EnsureSuccessStatusCode();
        (await VoidAsync(league.Manager, withEveFay.Id)).EnsureSuccessStatusCode();

        // Gus can't be Ann's partner while he stands in against them.
        Assert.Equal(
            "already-in-game",
            await ProblemTypeAsync(await SwapAsync(league.Manager, league.LeagueId, league.AnnBob, bob.PlayerId, gus.PlayerId), HttpStatusCode.Conflict));

        // Hal can, and plays the Game with Eve and Fay if it's played after all: Bob's sub went with him.
        var hal = await MemberAsync(league.Manager, league.ClubId, "Hal");
        (await SwapAsync(league.Manager, league.LeagueId, league.AnnBob, bob.PlayerId, hal.PlayerId)).EnsureSuccessStatusCode();
        (await UnvoidAsync(league.Manager, withEveFay.Id)).EnsureSuccessStatusCode();
        var game = await GameAsync(hal.Client, withEveFay.Id);
        Assert.Empty(game.Substitutes);
        Assert.Equal([hal.PlayerId], game.YourPlayerIds);
    }

    [Fact]
    public async Task A_partner_leaving_at_the_close_is_the_one_who_asked_and_the_Team_has_one()
    {
        var league = await SwapDoublesAsync();
        var (ann, bob) = (league.Players["Ann"], league.Players["Bob"]);
        (await AskToWithdrawAsync(bob, league.LeagueId)).EnsureSuccessStatusCode();
        var leaving = (Guid playerId) => LeavingAtCloseAsync(league.Manager, league.LeagueId, league.AnnBob, playerId);

        Assert.Equal("not-the-asker", await ProblemTypeAsync(await leaving(ann.PlayerId), HttpStatusCode.Conflict));
        Assert.Equal(HttpStatusCode.NoContent, (await leaving(bob.PlayerId)).StatusCode);
        // Saying it again changes nothing; naming the other Player is refused.
        Assert.Equal(HttpStatusCode.NoContent, (await leaving(bob.PlayerId)).StatusCode);
        Assert.Equal("already-leaving", await ProblemTypeAsync(await leaving(ann.PlayerId), HttpStatusCode.Conflict));
        Assert.Equal(WithdrawalStatus.PartnerLeaving, (await MyWithdrawalAsync(ann, league.LeagueId))!.Status);
    }

    [Fact]
    public async Task A_Manager_takes_back_a_partner_leaving_at_the_close()
    {
        var league = await SwapDoublesAsync();
        var (ann, bob) = (league.Players["Ann"], league.Players["Bob"]);
        // Nobody leaving changes nothing; a Team not in the League isn't there.
        Assert.Equal(HttpStatusCode.NoContent, (await TakeBackLeavingAsync(league.Manager, league.LeagueId, league.AnnBob)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await TakeBackLeavingAsync(league.Manager, league.LeagueId, Guid.NewGuid())).StatusCode);
        (await AskToWithdrawAsync(bob, league.LeagueId)).EnsureSuccessStatusCode();
        (await LeavingAtCloseAsync(league.Manager, league.LeagueId, league.AnnBob, bob.PlayerId)).EnsureSuccessStatusCode();
        // Only the League's Manager: a Player in the Team can't.
        Assert.Equal(HttpStatusCode.Forbidden, (await TakeBackLeavingAsync(bob.Client, league.LeagueId, league.AnnBob)).StatusCode);

        Assert.Equal(HttpStatusCode.NoContent, (await TakeBackLeavingAsync(league.Manager, league.LeagueId, league.AnnBob)).StatusCode);
        // Taking it back again changes nothing.
        Assert.Equal(HttpStatusCode.NoContent, (await TakeBackLeavingAsync(league.Manager, league.LeagueId, league.AnnBob)).StatusCode);

        // Bob stays after all: it goes, with the request it came from, and the close no longer waits on the Team.
        Assert.Null(await MyWithdrawalAsync(ann, league.LeagueId));
        Assert.Null(await MyWithdrawalAsync(bob, league.LeagueId));
        Assert.Empty((await LeagueAsync(league.Manager, league.LeagueId)).WithdrawalRequests);
        Assert.Empty((await LadderOfAsync(league.Manager, league.LeagueId)).Awaiting.PartnersLeaving);
        // A slip is put right by naming the other Player.
        Assert.Equal(HttpStatusCode.NoContent, (await LeavingAtCloseAsync(league.Manager, league.LeagueId, league.AnnBob, ann.PlayerId)).StatusCode);
        Assert.Equal([league.AnnBob], (await LadderOfAsync(league.Manager, league.LeagueId)).Awaiting.PartnersLeaving);
    }

    [Fact]
    public async Task A_partner_leaving_settled_meanwhile_cant_be_taken_back()
    {
        var league = await SwapDoublesAsync();
        var (bob, dan, gus) = (league.Players["Bob"], league.Players["Dan"], league.Players["Gus"]);
        (await LeavingAtCloseAsync(league.Manager, league.LeagueId, league.AnnBob, bob.PlayerId)).EnsureSuccessStatusCode();
        (await LeavingAtCloseAsync(league.Manager, league.LeagueId, league.CatDan, dan.PlayerId)).EnsureSuccessStatusCode();

        // Another Manager withdraws one Team, and puts the other's new partner in, while the first still has it open.
        (await league.Manager.PutAsync($"/leagues/{league.LeagueId}/teams/{league.AnnBob}/withdrawal", null)).EnsureSuccessStatusCode();
        (await SwapAsync(league.Manager, league.LeagueId, league.CatDan, dan.PlayerId, gus.PlayerId)).EnsureSuccessStatusCode();

        // Bob and Dan have left: neither can stay now.
        Assert.Equal("already-decided", await ProblemTypeAsync(await TakeBackLeavingAsync(league.Manager, league.LeagueId, league.AnnBob), HttpStatusCode.Conflict));
        Assert.Equal("already-decided", await ProblemTypeAsync(await TakeBackLeavingAsync(league.Manager, league.LeagueId, league.CatDan), HttpStatusCode.Conflict));
        Assert.Empty((await LadderOfAsync(league.Manager, league.LeagueId)).Awaiting.PartnersLeaving);
    }

    [Fact]
    public async Task On_the_Leagues_last_Stage_a_partner_cant_leave_at_the_close()
    {
        // One month, one Stage: the League ends at its close.
        var league = await SwapDoublesAsync(endDate: $"{Year}-07-31");

        Assert.Equal(
            "last-stage",
            await ProblemTypeAsync(
                await LeavingAtCloseAsync(league.Manager, league.LeagueId, league.AnnBob, league.Players["Bob"].PlayerId), HttpStatusCode.Conflict));
        // Swapping now still works.
        Assert.Equal(
            HttpStatusCode.NoContent,
            (await SwapAsync(league.Manager, league.LeagueId, league.AnnBob, league.Players["Bob"].PlayerId, league.Players["Gus"].PlayerId)).StatusCode);
    }

    [Fact]
    public async Task The_auto_roll_job_holds_a_Stage_whose_partner_leaves_at_the_close_until_the_swap()
    {
        var league = await SwapDoublesAsync(stageRoll: "Automatic");
        var (bob, gus) = (league.Players["Bob"], league.Players["Gus"]);
        (await LeavingAtCloseAsync(league.Manager, league.LeagueId, league.AnnBob, bob.PlayerId)).EnsureSuccessStatusCode();
        foreach (var game in (await LadderOfAsync(league.Manager, league.LeagueId)).Divisions.Single().Games)
        {
            (await RecordAsync(league.Manager, game.Id, [Set(6, 2)])).EnsureSuccessStatusCode();
        }

        // Just past midnight in London on 1 August, every Game scored: the Stage waits for Bob's replacement.
        factory.Clock.Now = new DateTimeOffset(Year, 7, 31, 23, 5, 0, TimeSpan.Zero);
        await RollAsync();
        var held = await LadderOfAsync(league.Manager, league.LeagueId);
        Assert.Equal(1, (int)held.Stage!.Number);
        Assert.True(held.HeldUp);

        (await SwapAsync(league.Manager, league.LeagueId, league.AnnBob, bob.PlayerId, gus.PlayerId)).EnsureSuccessStatusCode();
        await RollAsync();
        Assert.Equal(2, (int)(await LadderOfAsync(league.Manager, league.LeagueId)).Stage!.Number);
    }

    [Fact]
    public async Task Accepting_a_request_to_leave_withdraws_a_Team_whose_partner_was_leaving_at_the_close()
    {
        var league = await SwapDoublesAsync();
        var (ann, bob) = (league.Players["Ann"], league.Players["Bob"]);
        (await LeavingAtCloseAsync(league.Manager, league.LeagueId, league.AnnBob, bob.PlayerId)).EnsureSuccessStatusCode();
        Assert.Equal(bob.PlayerId, (await LeagueAsync(league.Manager, league.LeagueId)).Teams.Single(t => t.Id == league.AnnBob).LeavingPlayerId);
        // Ann would rather leave too, and the Manager agrees.
        (await AskToWithdrawAsync(ann, league.LeagueId)).EnsureSuccessStatusCode();
        var asked = (await LeagueAsync(league.Manager, league.LeagueId)).WithdrawalRequests.Single();

        (await DecideAsync(league.Manager, league.LeagueId, asked.Id, accept: true)).EnsureSuccessStatusCode();

        // The Team has withdrawn, and Bob's leaving went with it: nobody waits on a new partner.
        var team = (await LeagueAsync(league.Manager, league.LeagueId)).Teams.Single(t => t.Id == league.AnnBob);
        Assert.True(team.Withdrawn);
        Assert.Null(team.LeavingPlayerId);
        Assert.Equal(WithdrawalStatus.Accepted, (await MyWithdrawalAsync(ann, league.LeagueId))!.Status);
        Assert.Equal(WithdrawalStatus.Accepted, (await MyWithdrawalAsync(bob, league.LeagueId))!.Status);
        Assert.Empty((await LadderOfAsync(league.Manager, league.LeagueId)).Awaiting.PartnersLeaving);
    }

    [Fact]
    public async Task A_Player_whose_sub_played_a_Game_still_has_it_on_Home_once_its_scored()
    {
        var league = await SwapDoublesAsync();
        var (ann, bob) = (league.Players["Ann"], league.Players["Bob"]);
        var game = await GameBetweenAsync(league, league.AnnBob, league.CatDan);
        var sam = await MemberAsync(league.Manager, league.ClubId, "Sam");
        (await NameAsync(ann.Client, game.Id, bob.PlayerId, ann.PlayerId, sam.PlayerId)).EnsureSuccessStatusCode();

        (await SubmitAsync(sam.Client, game.Id, sam.PlayerId, [Set(6, 3)])).EnsureSuccessStatusCode();

        // Sam played it for Bob: it's still Bob's Game, with his partner and opponents.
        var bobs = (await HomeAsync(bob.Client, bob.PlayerId)).Leagues.Single().Games.Single(g => g.GameId == game.Id);
        Assert.NotNull(bobs.Score);
        Assert.Equal(["Ann"], bobs.Partners);
        Assert.Equal(["Cat", "Dan"], bobs.Opponents.Order());
        // The ladder names the Game as the Team's, as it names Games with a sub still to play: Ann & Bob, not Ann & Sam.
        var onLadder = (await LadderOfAsync(league.Manager, league.LeagueId)).Divisions.Single().Games.Single(g => g.Id == game.Id);
        Assert.Equal(["Ann", "Bob"], onLadder.Regulars![onLadder.FirstTeamId == league.AnnBob ? 0 : 1].Order());
    }

    [Fact]
    public async Task The_Manager_sees_who_asked_to_leave_and_both_partners_see_who_leaves_at_the_close()
    {
        var league = await SwapDoublesAsync();
        var (ann, bob) = (league.Players["Ann"], league.Players["Bob"]);
        (await AskToWithdrawAsync(bob, league.LeagueId)).EnsureSuccessStatusCode();
        // Who asked, so the Manager can swap them out from the request.
        Assert.Equal(bob.PlayerId, (await LeagueAsync(league.Manager, league.LeagueId)).WithdrawalRequests.Single().PlayerId);
        Assert.Equal(bob.PlayerId, (await MyWithdrawalAsync(ann, league.LeagueId))!.PlayerId);

        (await LeavingAtCloseAsync(league.Manager, league.LeagueId, league.AnnBob, bob.PlayerId)).EnsureSuccessStatusCode();

        // Ann reads "Bob leaves at the close", and Bob "You leave".
        Assert.Equal(bob.PlayerId, (await MyWithdrawalAsync(ann, league.LeagueId))!.PlayerId);
        Assert.Equal(bob.PlayerId, (await MyWithdrawalAsync(bob, league.LeagueId))!.PlayerId);
    }
}
