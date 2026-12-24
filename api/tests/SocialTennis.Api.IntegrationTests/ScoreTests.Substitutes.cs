using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Games.Contracts;
using SocialTennis.Api.Features.Leagues.Contracts;
using SocialTennis.Api.Features.Players.Contracts;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// Substitutes: a Player of the Club stands in for a Team's regular Player in one League Game.
/// A League setting the Manager decides; who plays is one rule (<c>GameLineup</c>); and the Game
/// records who played once it has a Score.
/// </summary>
public partial class ScoreTests
{
    [Fact]
    public async Task A_new_League_allows_Substitutes_unless_the_Manager_says_not_and_they_can_change_it_after_the_start()
    {
        var game = await SinglesAsync(OneSetOf6);
        Assert.True((await LeagueAsync(game.Manager, game.LeagueId)).SubstitutesAllowed);
        var noSubs = await CreateLeagueAsync(
            game.Manager,
            game.ClubId,
            ALeague(
                name: "No subs",
                scoreFormat: OneSetOf6,
                startDate: $"{Year}-07-01",
                endDate: $"{Year}-09-30",
                substitutesAllowed: false));
        Assert.False((await LeagueAsync(game.Manager, noSubs)).SubstitutesAllowed);

        // The League has started: the Manager unticks it, and ticks it again.
        Assert.Equal(
            HttpStatusCode.NoContent,
            (await game.Manager.PutAsJsonAsync($"/leagues/{game.LeagueId}/substitutes", new { allowed = false })).StatusCode);
        Assert.False((await LeagueAsync(game.Manager, game.LeagueId)).SubstitutesAllowed);
        Assert.Equal(
            HttpStatusCode.NoContent,
            (await game.Manager.PutAsJsonAsync($"/leagues/{game.LeagueId}/substitutes", new { allowed = true })).StatusCode);
        Assert.True((await LeagueAsync(game.Manager, game.LeagueId)).SubstitutesAllowed);

        // Saying nothing isn't a no.
        Assert.Contains("allowed", (await ErrorsAsync(await game.Manager.PutAsJsonAsync($"/leagues/{game.LeagueId}/substitutes", new { }))).Keys);
        // A Player in the League can see it, so is refused rather than told it isn't there (ADR-0017).
        Assert.Equal(
            HttpStatusCode.Forbidden,
            (await game.Una.Client.PutAsJsonAsync($"/leagues/{game.LeagueId}/substitutes", new { allowed = false })).StatusCode);
    }

    /// <summary>Names a Substitute straight in the database, as nothing else would: to see what a rule does with one.</summary>
    private async Task NameInDatabaseAsync(Guid leagueId, Guid gameId, Guid replaced, Guid substitute, Guid? byUserId = null)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<TennisDbContext>();
        db.GameSubstitutes.Add(new GameSubstitute
        {
            LeagueId = leagueId,
            GameId = gameId,
            ReplacedPlayerId = replaced,
            SubstitutePlayerId = substitute,
            NamedByUserId = byUserId,
            NamedAt = start,
        });
        await db.SaveChangesAsync();
    }

    /// <summary>Who the Game records as having played: Player, Side, Team and whom they stood in for.</summary>
    private async Task<List<(Guid PlayerId, int Side, Guid TeamId, Guid? ReplacedPlayerId)>> RecordOfAsync(Guid gameId)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<TennisDbContext>();
        var rows = await db.GamesPlayed.Where(p => p.GameId == gameId).OrderBy(p => p.Side).ThenBy(p => p.PlayerId).ToListAsync();
        return [.. rows.Select(p => (p.PlayerId, p.Side, p.TeamId, p.ReplacedPlayerId))];
    }

    [Fact]
    public async Task Entering_a_Score_records_who_played_and_the_record_stands_whatever_the_Substitutes_say_later()
    {
        var game = await SinglesAsync(OneSetOf6);
        var league = await LeagueAsync(game.Manager, game.LeagueId);
        var (unaTeam, vicTeam) = (TeamOf(league, game.Una.PlayerId), TeamOf(league, game.Vic.PlayerId));
        await NameInDatabaseAsync(game.LeagueId, game.GameId, game.Una.PlayerId, game.Wes.PlayerId);

        (await SubmitAsync(game.Vic.Client, game.GameId, game.Vic.PlayerId, [Set(2, 6)])).EnsureSuccessStatusCode();

        Assert.Equal(
            [(game.Wes.PlayerId, 1, unaTeam, game.Una.PlayerId), (game.Vic.PlayerId, 2, vicTeam, null)],
            await RecordOfAsync(game.GameId));

        // Whatever happens to the Game's Substitutes afterwards (nothing in the app can: they're closed once it's scored),
        // the Game is who played it.
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<TennisDbContext>();
            await db.GameSubstitutes.Where(s => s.GameId == game.GameId).ExecuteDeleteAsync();
        }
        await NameInDatabaseAsync(game.LeagueId, game.GameId, game.Vic.PlayerId, game.Una.PlayerId);
        var seen = await GameAsync(game.Vic.Client, game.GameId);
        Assert.Equal([["Wes"], ["Vic"]], seen.Sides.Select(s => s.Players.Select(p => p.Name).ToArray()));
        Assert.Equal([new GameSubstituteSummary(1, game.Una.PlayerId, "Una", game.Wes.PlayerId, "Wes")], seen.Substitutes);
        Assert.Equal([game.Vic.PlayerId], seen.YourPlayerIds);
        // Vic, who played, still corrects it; Una, who didn't, still can't.
        var version = seen.Score!.Version;
        Assert.Equal(HttpStatusCode.NoContent, (await CorrectAsync(game.Vic.Client, game.GameId, game.Vic.PlayerId, version, [Set(3, 6)])).StatusCode);
        Assert.Equal(
            "not-in-game",
            await ProblemTypeAsync(await CorrectAsync(game.Una.Client, game.GameId, game.Una.PlayerId, version, [Set(6, 3)]), HttpStatusCode.Forbidden));
    }

    [Fact]
    public async Task A_Managers_recorded_Score_records_who_played_too()
    {
        var game = await SinglesAsync(OneSetOf6);
        var league = await LeagueAsync(game.Manager, game.LeagueId);
        var sam = await MemberAsync(game.Manager, game.ClubId, "Sam");
        (await NameAsync(game.Manager, game.GameId, game.Vic.PlayerId, null, sam.PlayerId)).EnsureSuccessStatusCode();

        (await game.Manager.PostAsJsonAsync($"/games/{game.GameId}/score/record", new { playedOn = Today, sets = new[] { Set(6, 1) }, retirementWinner = (int?)null }))
            .EnsureSuccessStatusCode();

        Assert.Equal(
            [(game.Una.PlayerId, 1, TeamOf(league, game.Una.PlayerId), null), (sam.PlayerId, 2, TeamOf(league, game.Vic.PlayerId), game.Vic.PlayerId)],
            await RecordOfAsync(game.GameId));
    }

    [Fact]
    public async Task Deleting_a_Manager_who_named_a_Substitute_keeps_it_and_deleting_the_Substitute_lets_the_regular_play_again()
    {
        var game = await SinglesAsync(OneSetOf6);
        using var manager = await factory.CreateManagerClientAsync(game.ClubId);
        var managerId = await UserIdAsync(manager);
        await NameInDatabaseAsync(game.LeagueId, game.GameId, game.Una.PlayerId, game.Wes.PlayerId, managerId);

        // Who named it is a Restrict key, like who entered a Score: left in place, it would block the delete.
        Assert.Equal(HttpStatusCode.NoContent, (await DeleteUserAsync(managerId)).StatusCode);
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<TennisDbContext>();
            var named = await db.GameSubstitutes.SingleAsync(s => s.GameId == game.GameId);
            Assert.Equal((game.Wes.PlayerId, (Guid?)null), (named.SubstitutePlayerId, named.NamedByUserId));
        }
        Assert.Equal(["Wes"], (await GameAsync(game.Vic.Client, game.GameId)).Sides[0].Players.Select(p => p.Name));

        // A Former player can't play the Game, so the regular does.
        Assert.Equal(HttpStatusCode.NoContent, (await DeleteUserAsync(await UserIdAsync(game.Wes.Client))).StatusCode);
        Assert.Equal(["Una"], (await GameAsync(game.Vic.Client, game.GameId)).Sides[0].Players.Select(p => p.Name));
    }

    private static Task<HttpResponseMessage> NameAsync(HttpClient client, Guid gameId, Guid replaced, Guid? playerId, Guid substituteId) =>
        client.PutAsJsonAsync($"{AsActing(gameId, playerId)}/substitutes/{replaced}", new { substituteId });

    private static Task<HttpResponseMessage> RemoveAsync(HttpClient client, Guid gameId, Guid replaced, Guid? playerId) =>
        client.DeleteAsync($"{AsActing(gameId, playerId)}/substitutes/{replaced}");

    private static Task<HttpResponseMessage> CandidatesAsync(HttpClient client, Guid gameId, Guid? playerId) =>
        client.GetAsync($"{AsActing(gameId, playerId)}/substitute-candidates");

    /// <summary>The Game as the Acting Player, or as a manager of its League acting as no Player.</summary>
    private static string AsActing(Guid gameId, Guid? playerId) =>
        playerId is { } id ? $"/games/{gameId}/players/{id}" : $"/games/{gameId}";

    /// <summary>The names on each Side of the Game, Side 1 first, as <paramref name="client"/> sees it.</summary>
    private static async Task<string[][]> PlayersOfAsync(HttpClient client, Guid gameId) =>
        [.. (await GameAsync(client, gameId)).Sides.Select(s => s.Players.Select(p => p.Name).ToArray())];

    /// <summary>A started doubles League of two Teams, Ann and Bob over Cat and Dan: their Game.</summary>
    private async Task<(HttpClient Manager, Guid ClubId, Guid LeagueId, Guid GameId, List<(HttpClient Client, Guid PlayerId)> Players)> DoublesAsync()
    {
        var (clubId, manager) = await ClubAsync();
        var leagueId = await NewLeagueAsync(manager, clubId, OneSetOf6, "DoublesMix");
        var players = new List<(HttpClient Client, Guid PlayerId)>();
        foreach (var name in new[] { "Ann", "Bob", "Cat", "Dan" })
        {
            players.Add(await ParticipantAsync(manager, clubId, leagueId, name));
        }
        var pairs = new List<Guid>();
        foreach (var (first, second) in new[] { (players[0], players[1]), (players[2], players[3]) })
        {
            var paired = await manager.PostAsJsonAsync(
                $"/leagues/{leagueId}/teams", new { firstPlayerId = first.PlayerId, secondPlayerId = second.PlayerId });
            pairs.Add((await paired.Content.ReadFromJsonAsync<PairTeamResponse>())!.Id);
        }
        await StartAsync(manager, leagueId, [.. pairs]);
        var gameId = (await LadderOfAsync(manager, leagueId)).Divisions.Single().Games.Single().Id;
        return (manager, clubId, leagueId, gameId, players);
    }

    /// <summary>A started singles League of three, Una, Vic and Wes, all in one Division: its three Games, and Sam, in the Club, not the League.</summary>
    private async Task<Three> ThreeAsync()
    {
        var (clubId, manager) = await ClubAsync();
        var leagueId = await NewLeagueAsync(manager, clubId, OneSetOf6);
        var una = await ParticipantAsync(manager, clubId, leagueId, "Una");
        var vic = await ParticipantAsync(manager, clubId, leagueId, "Vic");
        var wes = await ParticipantAsync(manager, clubId, leagueId, "Wes");
        var league = await LeagueAsync(manager, leagueId);
        var (unaTeam, vicTeam, wesTeam) = (TeamOf(league, una.PlayerId), TeamOf(league, vic.PlayerId), TeamOf(league, wes.PlayerId));
        await StartAsync(manager, leagueId, [unaTeam, vicTeam, wesTeam]);
        var games = (await LadderOfAsync(manager, leagueId)).Divisions.Single().Games;
        Guid Between(Guid first, Guid second) => games.Single(g => g.FirstTeamId == first && g.SecondTeamId == second).Id;
        return new Three(
            manager, clubId, leagueId, una, vic, wes, await MemberAsync(manager, clubId, "Sam"),
            unaTeam, Between(unaTeam, vicTeam), Between(unaTeam, wesTeam), Between(vicTeam, wesTeam));
    }

    private sealed record Three(
        HttpClient Manager,
        Guid ClubId,
        Guid LeagueId,
        (HttpClient Client, Guid PlayerId) Una,
        (HttpClient Client, Guid PlayerId) Vic,
        (HttpClient Client, Guid PlayerId) Wes,
        (HttpClient Client, Guid PlayerId) Sam,
        Guid UnaTeam,
        Guid UnaVic,
        Guid UnaWes,
        Guid VicWes);

    [Fact]
    public async Task A_singles_Player_names_a_Club_member_for_one_Game_only_and_the_Team_is_unchanged()
    {
        var three = await ThreeAsync();
        var teams = (await LeagueAsync(three.Manager, three.LeagueId)).Teams;

        Assert.Equal(HttpStatusCode.NoContent, (await NameAsync(three.Una.Client, three.UnaVic, three.Una.PlayerId, three.Una.PlayerId, three.Sam.PlayerId)).StatusCode);

        // It stands at once, for that Game alone: Vic sees Sam on Una's Side; Una's Game with Wes is Una's, and so is every Team.
        Assert.Equal([["Sam"], ["Vic"]], await PlayersOfAsync(three.Vic.Client, three.UnaVic));
        Assert.Equal([["Una"], ["Wes"]], await PlayersOfAsync(three.Wes.Client, three.UnaWes));
        Assert.Equal(
            teams.Select(t => (t.Id, string.Join(",", t.PlayerIds))),
            (await LeagueAsync(three.Manager, three.LeagueId)).Teams.Select(t => (t.Id, string.Join(",", t.PlayerIds))));
    }

    [Fact]
    public async Task A_Substitute_from_outside_the_League_sees_scores_and_arranges_their_Game_alone_and_the_result_counts_to_the_regular()
    {
        var three = await ThreeAsync();
        var sam = three.Sam;
        Assert.Equal(HttpStatusCode.NotFound, (await sam.Client.GetAsync($"/games/{three.UnaVic}")).StatusCode);

        (await NameAsync(three.Una.Client, three.UnaVic, three.Una.PlayerId, three.Una.PlayerId, sam.PlayerId)).EnsureSuccessStatusCode();

        // Sam sees his Game, as his: not the League's other Games, nor its ladder.
        Assert.Equal([sam.PlayerId], (await GameAsync(sam.Client, three.UnaVic)).YourPlayerIds);
        Assert.Empty((await GameAsync(three.Una.Client, three.UnaVic)).YourPlayerIds);
        Assert.Equal(HttpStatusCode.NotFound, (await sam.Client.GetAsync($"/games/{three.UnaWes}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await sam.Client.GetAsync($"/games/{three.VicWes}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await sam.Client.GetAsync($"/leagues/{three.LeagueId}/ladder")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await ArrangeAsync(sam, three.UnaWes, Day(7, 20))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await SubmitAsync(sam.Client, three.UnaWes, sam.PlayerId, [Set(6, 2)])).StatusCode);

        // He arranges it and enters its Score; Una, whom he stands in for, does neither.
        Assert.Equal("not-in-game", await ProblemTypeAsync(await ArrangeAsync(three.Una, three.UnaVic, Day(7, 20)), HttpStatusCode.Forbidden));
        Assert.Equal(HttpStatusCode.NoContent, (await ArrangeAsync(sam, three.UnaVic, Day(7, 20), "6 - astro")).StatusCode);
        Assert.Equal("Sam", (await GameAsync(three.Vic.Client, three.UnaVic)).DateSetBy);
        Assert.Equal("not-in-game", await ProblemTypeAsync(await SubmitAsync(three.Una.Client, three.UnaVic, three.Una.PlayerId, [Set(6, 2)]), HttpStatusCode.Forbidden));
        Assert.Equal(HttpStatusCode.NoContent, (await SubmitAsync(sam.Client, three.UnaVic, sam.PlayerId, [Set(6, 2)])).StatusCode);
        var version = (await GameAsync(sam.Client, three.UnaVic)).Score!.Version;
        Assert.Equal("not-in-game", await ProblemTypeAsync(await CorrectAsync(three.Una.Client, three.UnaVic, three.Una.PlayerId, version, [Set(6, 1)]), HttpStatusCode.Forbidden));
        Assert.Equal(HttpStatusCode.NoContent, (await CorrectAsync(sam.Client, three.UnaVic, sam.PlayerId, version, [Set(6, 1)])).StatusCode);
        var score = (await GameAsync(three.Vic.Client, three.UnaVic)).Score!;
        Assert.Equal((1, "Sam"), (score.Winner, score.SubmittedBy));

        // The win is Una's Team's, the regular Competitor's: Sam has no place on the ladder.
        var standing = (await LadderOfAsync(three.Manager, three.LeagueId)).Divisions.Single().Standings.Single(s => s.TeamId == three.UnaTeam);
        Assert.Equal((1, 1, 6, 1), (standing.Played, standing.Won, standing.GamesFor, standing.GamesAgainst));
        // Played, it stays his to see.
        Assert.Equal([sam.PlayerId], (await GameAsync(sam.Client, three.UnaVic)).YourPlayerIds);
    }

    [Fact]
    public async Task A_Substitute_who_is_replaced_or_removed_no_longer_sees_the_Game()
    {
        var three = await ThreeAsync();
        var tom = await MemberAsync(three.Manager, three.ClubId, "Tom");
        (await NameAsync(three.Una.Client, three.UnaWes, three.Una.PlayerId, three.Una.PlayerId, three.Sam.PlayerId)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.OK, (await three.Sam.Client.GetAsync($"/games/{three.UnaWes}")).StatusCode);

        (await NameAsync(three.Una.Client, three.UnaWes, three.Una.PlayerId, three.Una.PlayerId, tom.PlayerId)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.NotFound, (await three.Sam.Client.GetAsync($"/games/{three.UnaWes}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await SubmitAsync(three.Sam.Client, three.UnaWes, three.Sam.PlayerId, [Set(6, 2)])).StatusCode);
        Assert.Empty((await HomeOfAsync(three.Sam)).StandingIn);
        Assert.Equal(HttpStatusCode.OK, (await tom.Client.GetAsync($"/games/{three.UnaWes}")).StatusCode);
        Assert.Equal([three.UnaWes], (await HomeOfAsync(tom)).StandingIn.Select(g => g.GameId));
        // Home shows a Player no Club they've left: Tom stays named until a regular or a Manager takes him off.
        (await tom.Client.DeleteAsync($"/players/{tom.PlayerId}/clubs/{three.ClubId}")).EnsureSuccessStatusCode();
        Assert.Empty((await HomeOfAsync(tom)).StandingIn);

        (await RemoveAsync(three.Una.Client, three.UnaWes, three.Una.PlayerId, three.Una.PlayerId)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.NotFound, (await tom.Client.GetAsync($"/games/{three.UnaWes}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await ArrangeAsync(tom, three.UnaWes, Day(7, 20))).StatusCode);
    }

    [Fact]
    public async Task Home_lists_the_Games_stood_in_by_Date_one_with_no_start_time_first_on_its_Date_then_those_with_none()
    {
        var three = await ThreeAsync();
        var sam = three.Sam;
        (await NameAsync(three.Una.Client, three.UnaVic, three.Una.PlayerId, three.Una.PlayerId, sam.PlayerId)).EnsureSuccessStatusCode();
        (await NameAsync(three.Una.Client, three.UnaWes, three.Una.PlayerId, three.Una.PlayerId, sam.PlayerId)).EnsureSuccessStatusCode();
        (await NameAsync(three.Vic.Client, three.VicWes, three.Vic.PlayerId, three.Vic.PlayerId, sam.PlayerId)).EnsureSuccessStatusCode();

        // The ladder's order reversed: Una and Vic's Game has no Date; Una and Wes's is at 18:00 on the Date Vic and
        // Wes's has with no start time. A Date now needs one, so that is a Game arranged before it did, as the
        // database may still hold.
        (await ArrangeAsync(sam, three.UnaWes, Day(7, 20))).EnsureSuccessStatusCode();
        (await ArrangeAsync(sam, three.VicWes, Day(7, 20))).EnsureSuccessStatusCode();
        using (var scope = factory.Services.CreateScope())
        {
            await scope.ServiceProvider.GetRequiredService<TennisDbContext>().Games
                .Where(g => g.Id == three.VicWes)
                .ExecuteUpdateAsync(set => set.SetProperty(g => g.StartTime, (TimeOnly?)null));
        }

        Assert.Equal([three.VicWes, three.UnaWes, three.UnaVic], (await HomeOfAsync(sam)).StandingIn.Select(g => g.GameId));
    }

    [Fact]
    public async Task Shared_days_count_the_Substitutes_days_and_not_the_replaced_Players()
    {
        var game = await SinglesAsync(OneSetOf6);
        var sam = await MemberAsync(game.Manager, game.ClubId, "Sam");
        // Before he stands in, Sam has no days to pick in a League he isn't in.
        Assert.Equal(HttpStatusCode.NotFound, (await FreeOnAsync(sam, game.LeagueId, Day(7, 15))).StatusCode);
        (await FreeOnAsync(game.Una, game.LeagueId, Day(7, 20))).EnsureSuccessStatusCode();
        (await FreeOnAsync(game.Vic, game.LeagueId, Day(7, 15), Day(7, 20))).EnsureSuccessStatusCode();
        Assert.Equal([On(7, 20)], SharedDates((await GameAsync(game.Vic.Client, game.GameId)).Availability!));

        (await NameAsync(game.Una.Client, game.GameId, game.Una.PlayerId, game.Una.PlayerId, sam.PlayerId)).EnsureSuccessStatusCode();

        // Until Sam picks, nothing suits everyone; Una's days don't count any more.
        var waiting = (await GameAsync(game.Vic.Client, game.GameId)).Availability!;
        Assert.Equal((0, "Sam"), (waiting.Shared.Count, waiting.NotGiven.Single()));
        Assert.Equal(HttpStatusCode.NoContent, (await FreeOnAsync(sam, game.LeagueId, Day(7, 15), Day(7, 25))).StatusCode);
        Assert.Equal([On(7, 15), On(7, 25)], FreeDates(await FreeDaysOfAsync(sam, game.LeagueId)));
        Assert.Equal([On(7, 15)], SharedDates((await GameAsync(game.Vic.Client, game.GameId)).Availability!));
        Assert.Equal([On(7, 15)], SharedDates((await GameAsync(sam.Client, game.GameId)).Availability!));

        // Taken off it, Sam has no days there.
        (await RemoveAsync(game.Una.Client, game.GameId, game.Una.PlayerId, game.Una.PlayerId)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.NotFound, (await sam.Client.GetAsync($"/leagues/{game.LeagueId}/players/{sam.PlayerId}/availability")).StatusCode);
        Assert.Equal([On(7, 20)], SharedDates((await GameAsync(game.Vic.Client, game.GameId)).Availability!));
    }

    [Fact]
    public async Task A_Foursomes_Substitute_stands_in_for_one_Player_and_the_games_count_to_the_Player_replaced()
    {
        var (manager, leagueId, players, teams) = await FoursomesAsync(Eight[..4]);
        await StartAsync(manager, leagueId, teams, divisions: [4]);
        var division = (await LadderOfAsync(manager, leagueId)).Divisions.Single();
        var (abVcd, acVbd) = (PairedGame(division, teams, 0, 1), PairedGame(division, teams, 0, 2));
        var (ann, bob, cat, dan) = (players[0], players[1], players[2], players[3]);
        var sam = await MemberAsync(manager, (await LeagueAsync(manager, leagueId)).ClubId, "Sam");

        // Ann names Sam for Bob, her partner in this Game; not for Cat, against her. Dan, Cat's partner here, could.
        Assert.Equal("not-on-side", await ProblemTypeAsync(await NameAsync(ann.Client, abVcd.Id, cat.PlayerId, ann.PlayerId, sam.PlayerId), HttpStatusCode.Forbidden));
        Assert.Equal(HttpStatusCode.NoContent, (await NameAsync(ann.Client, abVcd.Id, bob.PlayerId, ann.PlayerId, sam.PlayerId)).StatusCode);
        Assert.Equal(["Ann", "Sam"], (await PlayersOfAsync(dan.Client, abVcd.Id))[0].Select(name => name.Split(' ')[0]));
        // In Ann and Cat's Game, Bob plays with Dan as ever.
        Assert.Equal(["Bob", "Dan"], (await PlayersOfAsync(dan.Client, acVbd.Id))[1].Select(name => name.Split(' ')[0]));

        Assert.Equal("not-in-game", await ProblemTypeAsync(await SubmitAsync(bob.Client, abVcd.Id, bob.PlayerId, [Set(6, 2)]), HttpStatusCode.Forbidden));
        (await SubmitAsync(sam.Client, abVcd.Id, sam.PlayerId, [Set(6, 2)])).EnsureSuccessStatusCode();

        // Bob banks the 6 games Sam won for him.
        var standings = (await LadderOfAsync(manager, leagueId)).Divisions.Single().Standings;
        Assert.Equal(
            [(teams[0], 6), (teams[1], 6), (teams[2], 2), (teams[3], 2)],
            standings.Select(s => (s.TeamId, s.GamesFor)).OrderBy(s => Array.IndexOf(teams, s.TeamId)));
    }
    [Fact]
    public async Task Both_Sides_see_the_Substitute_as_a_sub_for_the_Player_they_replace_and_who_may_name_one()
    {
        var game = await SinglesAsync(OneSetOf6);
        var sam = await MemberAsync(game.Manager, game.ClubId, "Sam");
        var before = await GameAsync(game.Una.Client, game.GameId);
        Assert.Empty(before.Substitutes);
        Assert.Equal((true, true), (before.SubstitutesAllowed, before.CanNameSubstitutes));
        Assert.Equal([new GamePlayer(game.Una.PlayerId, "Una")], before.Sides[0].Players);

        (await NameAsync(game.Una.Client, game.GameId, game.Una.PlayerId, game.Una.PlayerId, sam.PlayerId)).EnsureSuccessStatusCode();

        var samForUna = new GameSubstituteSummary(1, game.Una.PlayerId, "Una", sam.PlayerId, "Sam");
        foreach (var client in new[] { game.Una.Client, game.Vic.Client, sam.Client, game.Wes.Client, game.Manager })
        {
            var seen = await GameAsync(client, game.GameId);
            Assert.Equal([new GamePlayer(sam.PlayerId, "Sam", false, game.Una.PlayerId, "Una")], seen.Sides[0].Players);
            Assert.Equal([new GamePlayer(game.Vic.PlayerId, "Vic")], seen.Sides[1].Players);
            Assert.Equal([samForUna], seen.Substitutes);
        }

        // Who plays, who is on the Team, and who may name one: Una and Vic on the Teams, and the Manager; not Sam, nor Wes.
        static string Ids(IEnumerable<Guid> ids) => string.Join(",", ids);
        var seenBy = new List<(string Plays, string Regulars, bool CanName)>();
        foreach (var client in new[] { game.Una.Client, game.Vic.Client, sam.Client, game.Wes.Client, game.Manager })
        {
            var seen = await GameAsync(client, game.GameId);
            seenBy.Add((Ids(seen.YourPlayerIds), Ids(seen.YourRegularPlayerIds), seen.CanNameSubstitutes));
        }
        Assert.Equal(
            [
                ("", Ids([game.Una.PlayerId]), true),
                (Ids([game.Vic.PlayerId]), Ids([game.Vic.PlayerId]), true),
                (Ids([sam.PlayerId]), "", false),
                ("", "", false),
                ("", "", true),
            ],
            seenBy);

        // The League's setting off: nobody may name one, and the Game says so.
        (await game.Manager.PutAsJsonAsync($"/leagues/{game.LeagueId}/substitutes", new { allowed = false })).EnsureSuccessStatusCode();
        var off = await GameAsync(game.Una.Client, game.GameId);
        Assert.Equal((false, false, samForUna), (off.SubstitutesAllowed, off.CanNameSubstitutes, off.Substitutes.Single()));
        (await game.Manager.PutAsJsonAsync($"/leagues/{game.LeagueId}/substitutes", new { allowed = true })).EnsureSuccessStatusCode();

        // Scored, it's settled: who played stays shown, and nobody names one.
        (await SubmitAsync(sam.Client, game.GameId, sam.PlayerId, [Set(6, 4)])).EnsureSuccessStatusCode();
        var scored = await GameAsync(game.Manager, game.GameId);
        Assert.Equal((false, samForUna), (scored.CanNameSubstitutes, scored.Substitutes.Single()));
        Assert.Equal("Una", scored.Sides[0].Players.Single().SubFor);
    }

    [Fact]
    public async Task A_Substitute_is_changed_or_removed_until_the_Game_has_a_Score_and_then_none_of_the_three_is_allowed()
    {
        var game = await SinglesAsync(OneSetOf6);
        var sam = await MemberAsync(game.Manager, game.ClubId, "Sam");
        var tom = await MemberAsync(game.Manager, game.ClubId, "Tom");

        (await NameAsync(game.Una.Client, game.GameId, game.Una.PlayerId, game.Una.PlayerId, sam.PlayerId)).EnsureSuccessStatusCode();
        // Naming the same one again changes nothing; naming another changes it.
        Assert.Equal(HttpStatusCode.NoContent, (await NameAsync(game.Una.Client, game.GameId, game.Una.PlayerId, game.Una.PlayerId, sam.PlayerId)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await NameAsync(game.Una.Client, game.GameId, game.Una.PlayerId, game.Una.PlayerId, tom.PlayerId)).StatusCode);
        Assert.Equal([["Tom"], ["Vic"]], await PlayersOfAsync(game.Vic.Client, game.GameId));
        Assert.Equal(HttpStatusCode.NoContent, (await RemoveAsync(game.Una.Client, game.GameId, game.Una.PlayerId, game.Una.PlayerId)).StatusCode);
        Assert.Equal([["Una"], ["Vic"]], await PlayersOfAsync(game.Vic.Client, game.GameId));
        // Removing one that isn't there changes nothing.
        Assert.Equal(HttpStatusCode.NoContent, (await RemoveAsync(game.Una.Client, game.GameId, game.Una.PlayerId, game.Una.PlayerId)).StatusCode);

        (await NameAsync(game.Una.Client, game.GameId, game.Una.PlayerId, game.Una.PlayerId, sam.PlayerId)).EnsureSuccessStatusCode();
        (await SubmitAsync(game.Vic.Client, game.GameId, game.Vic.PlayerId, [Set(6, 3)])).EnsureSuccessStatusCode();

        Assert.Equal("already-scored", await ProblemTypeAsync(await NameAsync(game.Vic.Client, game.GameId, game.Vic.PlayerId, game.Vic.PlayerId, tom.PlayerId), HttpStatusCode.Conflict));
        Assert.Equal("already-scored", await ProblemTypeAsync(await NameAsync(game.Una.Client, game.GameId, game.Una.PlayerId, game.Una.PlayerId, tom.PlayerId), HttpStatusCode.Conflict));
        Assert.Equal("already-scored", await ProblemTypeAsync(await RemoveAsync(game.Una.Client, game.GameId, game.Una.PlayerId, game.Una.PlayerId), HttpStatusCode.Conflict));
        Assert.Equal("already-scored", await ProblemTypeAsync(await NameAsync(game.Manager, game.GameId, game.Una.PlayerId, null, tom.PlayerId), HttpStatusCode.Conflict));
        Assert.Equal([["Sam"], ["Vic"]], await PlayersOfAsync(game.Vic.Client, game.GameId));
    }

    [Fact]
    public async Task A_League_that_disallows_Substitutes_refuses_new_and_changed_ones_keeps_those_named_and_lets_them_go()
    {
        var game = await SinglesAsync(OneSetOf6);
        var sam = await MemberAsync(game.Manager, game.ClubId, "Sam");
        var tom = await MemberAsync(game.Manager, game.ClubId, "Tom");
        (await NameAsync(game.Una.Client, game.GameId, game.Una.PlayerId, game.Una.PlayerId, sam.PlayerId)).EnsureSuccessStatusCode();

        (await game.Manager.PutAsJsonAsync($"/leagues/{game.LeagueId}/substitutes", new { allowed = false })).EnsureSuccessStatusCode();

        Assert.Equal("substitutes-off", await ProblemTypeAsync(await NameAsync(game.Vic.Client, game.GameId, game.Vic.PlayerId, game.Vic.PlayerId, tom.PlayerId), HttpStatusCode.Conflict));
        Assert.Equal("substitutes-off", await ProblemTypeAsync(await NameAsync(game.Una.Client, game.GameId, game.Una.PlayerId, game.Una.PlayerId, tom.PlayerId), HttpStatusCode.Conflict));
        Assert.Equal("substitutes-off", await ProblemTypeAsync(await CandidatesAsync(game.Una.Client, game.GameId, game.Una.PlayerId), HttpStatusCode.Conflict));
        Assert.Equal([["Sam"], ["Vic"]], await PlayersOfAsync(game.Vic.Client, game.GameId));
        Assert.Equal(HttpStatusCode.NoContent, (await RemoveAsync(game.Una.Client, game.GameId, game.Una.PlayerId, game.Una.PlayerId)).StatusCode);
        Assert.Equal([["Una"], ["Vic"]], await PlayersOfAsync(game.Vic.Client, game.GameId));
    }

    [Fact]
    public async Task Only_someone_on_the_Side_or_a_Manager_of_the_League_names_one_and_only_a_member_of_the_Club_not_already_playing_stands_in()
    {
        var game = await SinglesAsync(OneSetOf6);
        var sam = await MemberAsync(game.Manager, game.ClubId, "Sam");
        var (elsewhere, elsewhereManager) = await ClubAsync();
        var stranger = await MemberAsync(elsewhereManager, elsewhere, "Stranger");

        // Vic, the other Side, and Wes, in the League but not the Game, aren't on Una's Side.
        Assert.Equal("not-on-side", await ProblemTypeAsync(await NameAsync(game.Vic.Client, game.GameId, game.Una.PlayerId, game.Vic.PlayerId, sam.PlayerId), HttpStatusCode.Forbidden));
        Assert.Equal("not-on-side", await ProblemTypeAsync(await NameAsync(game.Wes.Client, game.GameId, game.Una.PlayerId, game.Wes.PlayerId, sam.PlayerId), HttpStatusCode.Forbidden));
        // Acting as no Player is for a manager of the League.
        Assert.Equal("not-on-side", await ProblemTypeAsync(await NameAsync(game.Wes.Client, game.GameId, game.Una.PlayerId, null, sam.PlayerId), HttpStatusCode.Forbidden));
        // Someone who can't see the Game, a Player the User doesn't hold, and a replaced Player who isn't a regular of it: not there.
        Assert.Equal(HttpStatusCode.NotFound, (await NameAsync(sam.Client, game.GameId, game.Una.PlayerId, sam.PlayerId, sam.PlayerId)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await NameAsync(game.Una.Client, game.GameId, game.Una.PlayerId, game.Vic.PlayerId, sam.PlayerId)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await NameAsync(game.Una.Client, game.GameId, game.Wes.PlayerId, game.Una.PlayerId, sam.PlayerId)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await RemoveAsync(game.Una.Client, game.GameId, game.Wes.PlayerId, game.Una.PlayerId)).StatusCode);

        // Already playing, on either Side, or the Player replaced; and someone of another Club.
        Assert.Equal("already-in-game", await ProblemTypeAsync(await NameAsync(game.Una.Client, game.GameId, game.Una.PlayerId, game.Una.PlayerId, game.Vic.PlayerId), HttpStatusCode.Conflict));
        Assert.Equal("already-in-game", await ProblemTypeAsync(await NameAsync(game.Una.Client, game.GameId, game.Una.PlayerId, game.Una.PlayerId, game.Una.PlayerId), HttpStatusCode.Conflict));
        Assert.Equal(["Pick a member of the Club."], (await ErrorsAsync(await NameAsync(game.Una.Client, game.GameId, game.Una.PlayerId, game.Una.PlayerId, stranger.PlayerId)))["substituteId"]);
        Assert.Contains("substituteId", (await ErrorsAsync(await NameAsync(game.Una.Client, game.GameId, game.Una.PlayerId, game.Una.PlayerId, Guid.Empty))).Keys);

        // Sam stands in for Una, then can't stand in for Vic too.
        (await NameAsync(game.Una.Client, game.GameId, game.Una.PlayerId, game.Una.PlayerId, sam.PlayerId)).EnsureSuccessStatusCode();
        Assert.Equal("already-in-game", await ProblemTypeAsync(await NameAsync(game.Vic.Client, game.GameId, game.Vic.PlayerId, game.Vic.PlayerId, sam.PlayerId), HttpStatusCode.Conflict));

        // Sam sees the Game now, but standing in makes nobody a regular: he can't name another for Una.
        var tom = await MemberAsync(game.Manager, game.ClubId, "Tom");
        Assert.Equal("not-on-side", await ProblemTypeAsync(await NameAsync(sam.Client, game.GameId, game.Una.PlayerId, sam.PlayerId, tom.PlayerId), HttpStatusCode.Forbidden));
        Assert.Equal("not-on-side", await ProblemTypeAsync(await RemoveAsync(sam.Client, game.GameId, game.Una.PlayerId, sam.PlayerId), HttpStatusCode.Forbidden));
        Assert.Equal("not-on-side", await ProblemTypeAsync(await CandidatesAsync(sam.Client, game.GameId, sam.PlayerId), HttpStatusCode.Forbidden));
        // Una, replaced, still changes who stands in for her.
        Assert.Equal(HttpStatusCode.NoContent, (await NameAsync(game.Una.Client, game.GameId, game.Una.PlayerId, game.Una.PlayerId, tom.PlayerId)).StatusCode);
        Assert.Equal([["Tom"], ["Vic"]], await PlayersOfAsync(game.Vic.Client, game.GameId));
    }

    [Fact]
    public async Task A_Manager_of_the_League_names_or_removes_one_for_any_Game_in_it_acting_as_no_Player()
    {
        var game = await SinglesAsync(OneSetOf6);
        var sam = await MemberAsync(game.Manager, game.ClubId, "Sam");
        // A League manager with no Player in it, assigned to run it.
        var (leagueManager, _) = await MemberAsync(game.Manager, game.ClubId, "Lee Manager");
        (await game.Manager.PutAsync($"/leagues/{game.LeagueId}/managers/{await UserIdAsync(leagueManager)}", null)).EnsureSuccessStatusCode();

        Assert.Equal(HttpStatusCode.NoContent, (await NameAsync(leagueManager, game.GameId, game.Vic.PlayerId, null, sam.PlayerId)).StatusCode);
        Assert.Equal([["Una"], ["Sam"]], await PlayersOfAsync(game.Una.Client, game.GameId));
        Assert.Equal(HttpStatusCode.NoContent, (await RemoveAsync(game.Manager, game.GameId, game.Vic.PlayerId, null)).StatusCode);
        Assert.Equal([["Una"], ["Vic"]], await PlayersOfAsync(game.Una.Client, game.GameId));

        // Not once the Game is marked not played, or its Stage has closed.
        (await game.Manager.PutAsync($"/games/{game.GameId}/not-played", null)).EnsureSuccessStatusCode();
        Assert.Equal("not-played", await ProblemTypeAsync(await NameAsync(game.Manager, game.GameId, game.Vic.PlayerId, null, sam.PlayerId), HttpStatusCode.Conflict));
        await CloseStageAsync(game.LeagueId);
        Assert.Equal("stage-closed", await ProblemTypeAsync(await NameAsync(game.Manager, game.GameId, game.Vic.PlayerId, null, sam.PlayerId), HttpStatusCode.Conflict));
    }

    [Fact]
    public async Task Either_Player_of_a_doubles_Team_names_one_for_either_of_them_and_the_other_Team_cant()
    {
        var (manager, clubId, _, gameId, players) = await DoublesAsync();
        var (ann, bob, cat, dan) = (players[0], players[1], players[2], players[3]);
        var sam = await MemberAsync(manager, clubId, "Sam");
        var sue = await MemberAsync(manager, clubId, "Sue");

        Assert.Equal(HttpStatusCode.NoContent, (await NameAsync(ann.Client, gameId, bob.PlayerId, ann.PlayerId, sam.PlayerId)).StatusCode);
        Assert.Equal(["Ann", "Sam"], (await PlayersOfAsync(dan.Client, gameId))[0].Order());
        // Bob, replaced, names someone for Ann too: the whole Team stands in.
        Assert.Equal(HttpStatusCode.NoContent, (await NameAsync(bob.Client, gameId, ann.PlayerId, bob.PlayerId, sue.PlayerId)).StatusCode);
        Assert.Equal(["Sam", "Sue"], (await PlayersOfAsync(dan.Client, gameId))[0].Order());
        Assert.Equal("not-on-side", await ProblemTypeAsync(await NameAsync(cat.Client, gameId, ann.PlayerId, cat.PlayerId, sue.PlayerId), HttpStatusCode.Forbidden));
        Assert.Equal("not-on-side", await ProblemTypeAsync(await RemoveAsync(cat.Client, gameId, ann.PlayerId, cat.PlayerId), HttpStatusCode.Forbidden));
        // A regular of the Team is already in the Game, replaced or not.
        Assert.Equal("already-in-game", await ProblemTypeAsync(await NameAsync(cat.Client, gameId, dan.PlayerId, cat.PlayerId, bob.PlayerId), HttpStatusCode.Conflict));
    }

    [Fact]
    public async Task A_withdrawn_Teams_Games_take_no_Substitute()
    {
        var game = await SinglesAsync(OneSetOf6);
        var sam = await MemberAsync(game.Manager, game.ClubId, "Sam");
        var league = await LeagueAsync(game.Manager, game.LeagueId);
        (await game.Manager.PutAsync($"/leagues/{game.LeagueId}/teams/{TeamOf(league, game.Vic.PlayerId)}/withdrawal", null)).EnsureSuccessStatusCode();

        Assert.Equal("team-withdrawn", await ProblemTypeAsync(await NameAsync(game.Manager, game.GameId, game.Vic.PlayerId, null, sam.PlayerId), HttpStatusCode.Conflict));
        // The other Side isn't withdrawn, though its Game won't be played: settling that is the Manager's.
        Assert.Equal(HttpStatusCode.NoContent, (await NameAsync(game.Una.Client, game.GameId, game.Una.PlayerId, game.Una.PlayerId, sam.PlayerId)).StatusCode);
        // So the Game offers it to Una and the Manager, not to Vic, whose every name would be refused.
        Assert.False((await GameAsync(game.Vic.Client, game.GameId)).CanNameSubstitutes);
        Assert.True((await GameAsync(game.Una.Client, game.GameId)).CanNameSubstitutes);
        Assert.True((await GameAsync(game.Manager, game.GameId)).CanNameSubstitutes);
        // Nor does Vic get the Club's members to pick from: there's nobody on Vic's Side to name one for.
        Assert.Equal("team-withdrawn", await ProblemTypeAsync(await CandidatesAsync(game.Vic.Client, game.GameId, game.Vic.PlayerId), HttpStatusCode.Conflict));
        Assert.Equal(HttpStatusCode.OK, (await CandidatesAsync(game.Una.Client, game.GameId, game.Una.PlayerId)).StatusCode);
    }

    [Fact]
    public async Task A_Foursomes_Player_who_withdrew_can_still_name_one_for_their_partner_in_a_Game()
    {
        var (manager, leagueId, players, teams) = await FoursomesAsync(Eight[..4]);
        await StartAsync(manager, leagueId, teams, divisions: [4]);
        var abVcd = PairedGame((await LadderOfAsync(manager, leagueId)).Divisions.Single(), teams, 0, 1);
        var (ann, bob) = (players[0], players[1]);
        var sam = await MemberAsync(manager, (await LeagueAsync(manager, leagueId)).ClubId, "Sam");
        // Ann withdraws on her own; Bob, her partner in this Game, hasn't.
        (await manager.PutAsync($"/leagues/{leagueId}/teams/{teams[0]}/withdrawal", null)).EnsureSuccessStatusCode();

        Assert.True((await GameAsync(ann.Client, abVcd.Id)).CanNameSubstitutes);
        Assert.Equal(HttpStatusCode.OK, (await CandidatesAsync(ann.Client, abVcd.Id, ann.PlayerId)).StatusCode);
        Assert.Equal("team-withdrawn", await ProblemTypeAsync(await NameAsync(ann.Client, abVcd.Id, ann.PlayerId, ann.PlayerId, sam.PlayerId), HttpStatusCode.Conflict));
        Assert.Equal(HttpStatusCode.NoContent, (await NameAsync(ann.Client, abVcd.Id, bob.PlayerId, ann.PlayerId, sam.PlayerId)).StatusCode);
    }

    [Fact]
    public async Task Who_could_stand_in_is_the_Clubs_members_not_in_the_Game_by_name_for_whoever_may_name_one()
    {
        var game = await SinglesAsync(OneSetOf6);
        var sam = await MemberAsync(game.Manager, game.ClubId, "Sam");
        var tom = await MemberAsync(game.Manager, game.ClubId, "Tom");
        // Asking to join isn't being a member.
        var asking = await factory.CreateSignedInClientAsync();
        var askingId = (await (await asking.PostAsJsonAsync("/players", new { name = "Asking" })).Content.ReadFromJsonAsync<CreatePlayerResponse>())!.Id;
        (await factory.AskToJoinAsync(asking, game.ClubId, askingId)).EnsureSuccessStatusCode();
        (await NameAsync(game.Vic.Client, game.GameId, game.Vic.PlayerId, game.Vic.PlayerId, tom.PlayerId)).EnsureSuccessStatusCode();

        var response = await CandidatesAsync(game.Una.Client, game.GameId, game.Una.PlayerId);

        // Not Una or Vic, who are on its Teams, nor Tom, standing in; Wes, in the League off the ladder, could.
        var candidates = (await response.Content.ReadFromJsonAsync<GetSubstituteCandidatesResponse>())!;
        Assert.Equal(["Sam", "Wes"], candidates.Candidates.Select(c => c.Name));
        Assert.Equal([sam.PlayerId, game.Wes.PlayerId], candidates.Candidates.Select(c => c.PlayerId));
        Assert.Equal(2, candidates.Page.Total);
        // Names only: nothing in it says more.
        Assert.DoesNotContain("@", await response.Content.ReadAsStringAsync());
        // A Manager of the League, acting as no Player, sees the same.
        Assert.Equal(
            ["Sam", "Wes"],
            (await (await CandidatesAsync(game.Manager, game.GameId, null)).Content.ReadFromJsonAsync<GetSubstituteCandidatesResponse>())!.Candidates.Select(c => c.Name));
        // Not for Wes, who isn't in the Game; nor anyone who can't see it.
        Assert.Equal("not-on-side", await ProblemTypeAsync(await CandidatesAsync(game.Wes.Client, game.GameId, game.Wes.PlayerId), HttpStatusCode.Forbidden));
        Assert.Equal("not-on-side", await ProblemTypeAsync(await CandidatesAsync(game.Wes.Client, game.GameId, null), HttpStatusCode.Forbidden));
        Assert.Equal(HttpStatusCode.NotFound, (await CandidatesAsync(sam.Client, game.GameId, sam.PlayerId)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await CandidatesAsync(game.Una.Client, Guid.NewGuid(), game.Una.PlayerId)).StatusCode);
        // Nor once it has a Score.
        (await SubmitAsync(game.Una.Client, game.GameId, game.Una.PlayerId, [Set(6, 3)])).EnsureSuccessStatusCode();
        Assert.Equal("already-scored", await ProblemTypeAsync(await CandidatesAsync(game.Una.Client, game.GameId, game.Una.PlayerId), HttpStatusCode.Conflict));
    }

    private static async Task<GetPlayerGamesResponse> HomeOfAsync((HttpClient Client, Guid PlayerId) player) =>
        (await player.Client.GetFromJsonAsync<GetPlayerGamesResponse>($"/players/{player.PlayerId}/games"))!;

    [Fact]
    public async Task Home_shows_each_Games_Substitutes_and_the_Substitute_the_Game_they_stand_in_until_its_Stage_closes()
    {
        var three = await ThreeAsync();
        var sam = three.Sam;
        (await NameAsync(three.Una.Client, three.UnaVic, three.Una.PlayerId, three.Una.PlayerId, sam.PlayerId)).EnsureSuccessStatusCode();
        (await ArrangeAsync(sam, three.UnaVic, Day(7, 20), "6 - astro")).EnsureSuccessStatusCode();

        // Una's Games: Sam stands in for her against Vic, not against Wes. Vic sees it from his side.
        var unas = (await HomeOfAsync(three.Una)).Leagues.Single().Games;
        Assert.Equal([new PlayerGameSubstitute("Sam", three.Una.PlayerId, "Una")], unas.Single(g => g.GameId == three.UnaVic).Substitutes);
        Assert.Empty(unas.Single(g => g.GameId == three.UnaWes).Substitutes);
        var vics = (await HomeOfAsync(three.Vic)).Leagues.Single().Games.Single(g => g.GameId == three.UnaVic);
        Assert.Equal(["Una"], vics.Opponents);
        Assert.Equal([new PlayerGameSubstitute("Sam", three.Una.PlayerId, "Una")], vics.Substitutes);
        Assert.Empty((await HomeOfAsync(three.Una)).StandingIn);

        // Sam is in no League: his Home has the Game he stands in.
        var sams = await HomeOfAsync(sam);
        Assert.Empty(sams.Leagues);
        var standing = Assert.Single(sams.StandingIn);
        Assert.Equal(
            (three.UnaVic, three.LeagueId, "Summer SinglesMixed", 1, three.Una.PlayerId, "Una"),
            (standing.GameId, standing.LeagueId, standing.LeagueName, standing.YourSide, standing.SubForPlayerId, standing.SubFor));
        Assert.Equal((await three.Manager.GetClubAsync(three.ClubId)).Name, standing.ClubName);
        Assert.Equal((1, On(7, 1), On(7, 31)), (standing.Stage.Number, standing.Stage.StartDate, standing.Stage.EndDate));
        Assert.Equal((0, "Vic"), (standing.Partners.Count, standing.Opponents.Single()));
        Assert.Equal((On(7, 20), new TimeOnly(18, 0), "6 - astro", false), (standing.Date, standing.StartTime, standing.Court, standing.NotPlayed));
        Assert.Null(standing.Score);

        // Vic leaves: this Game won't be played, on Sam's Home and Una's, and Una's with Wes still will.
        var league = await LeagueAsync(three.Manager, three.LeagueId);
        Assert.False(standing.Withdrawn);
        (await three.Manager.PutAsync($"/leagues/{three.LeagueId}/teams/{TeamOf(league, three.Vic.PlayerId)}/withdrawal", null)).EnsureSuccessStatusCode();
        Assert.True(Assert.Single((await HomeOfAsync(sam)).StandingIn).Withdrawn);
        Assert.Equal([three.UnaVic], (await HomeOfAsync(three.Una)).Leagues.Single().Games.Where(g => g.Withdrawn).Select(g => g.GameId));

        // Played before he left, it stays until the Stage closes.
        (await SubmitAsync(sam.Client, three.UnaVic, sam.PlayerId, [Set(6, 3)])).EnsureSuccessStatusCode();
        Assert.Equal(1, Assert.Single((await HomeOfAsync(sam)).StandingIn).Score!.Winner);
        await CloseStageAsync(three.LeagueId);
        Assert.Empty((await HomeOfAsync(sam)).StandingIn);
    }
}
