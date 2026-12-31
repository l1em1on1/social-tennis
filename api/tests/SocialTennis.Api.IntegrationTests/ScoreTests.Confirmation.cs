using System.Net;
using System.Net.Http.Json;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Games.Contracts;
using SocialTennis.Api.Features.Leagues.Contracts;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>A League that asks the other side to confirm each Score (<see cref="ScoreConfirmation"/>).</summary>
public partial class ScoreTests
{
    private static Task<HttpResponseMessage> SetConfirmScoresAsync(HttpClient client, Guid leagueId, bool confirm) =>
        client.PutAsJsonAsync($"/leagues/{leagueId}/confirm-scores", new { confirm });

    private static Task<HttpResponseMessage> ConfirmAsync(HttpClient client, Guid gameId, Guid playerId, uint version) =>
        client.PutAsJsonAsync($"/games/{gameId}/players/{playerId}/score/confirmed", new { version });

    private static Task<HttpResponseMessage> QueryAsync(
        HttpClient client, Guid gameId, Guid playerId, uint version, object[] sets, string? note = null) =>
        client.PutAsJsonAsync($"/games/{gameId}/players/{playerId}/score/query", new { playedOn = Today, sets, note, version });

    private static Task<HttpResponseMessage> AcceptAsync(HttpClient client, Guid gameId, Guid playerId, uint version) =>
        client.PutAsJsonAsync($"/games/{gameId}/players/{playerId}/score/query/accepted", new { version });

    private static async Task<GameScoreConfirmation?> ConfirmationAsync(HttpClient client, Guid gameId) =>
        (await GameAsync(client, gameId)).Score!.Confirmation;

    private static async Task<ScoreConfirmationStatus?> StatusAsync(HttpClient client, Guid gameId) =>
        (await ConfirmationAsync(client, gameId))?.Status;

    private async Task<Singles> AskedAsync()
    {
        var game = await SinglesAsync(OneSetOf6);
        (await SetConfirmScoresAsync(game.Manager, game.LeagueId, true)).EnsureSuccessStatusCode();
        (await SubmitAsync(game.Una.Client, game.GameId, game.Una.PlayerId, [Set(6, 2)])).EnsureSuccessStatusCode();
        return game;
    }

    private async Task<Singles> QueriedAsync(string? note = null)
    {
        var game = await AskedAsync();
        var asked = (await ConfirmationAsync(game.Vic.Client, game.GameId))!;
        (await QueryAsync(game.Vic.Client, game.GameId, game.Vic.PlayerId, asked.Version, [Set(6, 4)], note)).EnsureSuccessStatusCode();
        return game;
    }

    [Fact]
    public async Task Unless_a_League_asks_for_it_nobody_confirms_a_Score()
    {
        var game = await SinglesAsync(OneSetOf6);
        (await SubmitAsync(game.Una.Client, game.GameId, game.Una.PlayerId, [Set(6, 2)])).EnsureSuccessStatusCode();

        Assert.False((await LeagueAsync(game.Manager, game.LeagueId)).ConfirmScores);
        Assert.Null(await ConfirmationAsync(game.Vic.Client, game.GameId));
        Assert.Equal(
            "nothing-to-answer",
            await ConflictTypeAsync(await ConfirmAsync(game.Vic.Client, game.GameId, game.Vic.PlayerId, 1)));
        // The other side still corrects it outright.
        var version = (await GameAsync(game.Vic.Client, game.GameId)).Score!.Version;
        (await CorrectAsync(game.Vic.Client, game.GameId, game.Vic.PlayerId, version, [Set(2, 6)])).EnsureSuccessStatusCode();
    }

    [Fact]
    public async Task Only_a_Manager_says_whether_a_League_asks()
    {
        var game = await SinglesAsync(OneSetOf6);

        Assert.Equal(HttpStatusCode.Forbidden, (await SetConfirmScoresAsync(game.Una.Client, game.LeagueId, true)).StatusCode);
        Assert.Equal(
            HttpStatusCode.BadRequest,
            (await game.Manager.PutAsJsonAsync($"/leagues/{game.LeagueId}/confirm-scores", new { })).StatusCode);
        (await SetConfirmScoresAsync(game.Manager, game.LeagueId, true)).EnsureSuccessStatusCode();

        Assert.True((await LeagueAsync(game.Manager, game.LeagueId)).ConfirmScores);
        Assert.True((await LadderOfAsync(game.Una.Client, game.LeagueId)).Setup!.ConfirmScores);
    }

    [Fact]
    public async Task A_League_can_ask_from_the_start()
    {
        var (clubId, manager) = await ClubAsync();

        var asks = await CreateLeagueAsync(manager, clubId, ALeague(name: "Confirming", confirmScores: true));

        Assert.True((await LeagueAsync(manager, asks)).ConfirmScores);
    }

    [Fact]
    public async Task Each_side_is_told_its_turn_and_only_who_may_change_the_Score_is_offered_it()
    {
        var game = await AskedAsync();
        async Task<(ScoreTurn?, GameOperationAnswer?, ScoreTurn?)> SeesAsync((HttpClient Client, Guid PlayerId) player)
        {
            var seen = await GameAsync(player.Client, game.GameId);
            var home = (await HomeAsync(player.Client, player.PlayerId)).Leagues.Single().Games.Single(g => g.GameId == game.GameId);
            return (seen.Score!.Confirmation!.Turns.SingleOrDefault(t => t.PlayerId == player.PlayerId)?.Turn, seen.Operations.CorrectScore, home.Turn);
        }

        Assert.Equal((null, GameOperationAnswer.Permitted, null), await SeesAsync(game.Una));
        Assert.Equal((ScoreTurn.Answer, GameOperationAnswer.ScoreToAnswer, ScoreTurn.Answer), await SeesAsync(game.Vic));

        var asked = (await ConfirmationAsync(game.Vic.Client, game.GameId))!;
        (await QueryAsync(game.Vic.Client, game.GameId, game.Vic.PlayerId, asked.Version, [Set(6, 4)])).EnsureSuccessStatusCode();

        Assert.Equal((ScoreTurn.Decide, GameOperationAnswer.Permitted, ScoreTurn.Decide), await SeesAsync(game.Una));
        Assert.Equal((ScoreTurn.Reconsider, GameOperationAnswer.ScoreToAnswer, ScoreTurn.Reconsider), await SeesAsync(game.Vic));
    }

    [Fact]
    public async Task The_other_side_is_asked_and_confirms_while_the_Score_counts_at_once()
    {
        var game = await AskedAsync();

        var asked = (await ConfirmationAsync(game.Vic.Client, game.GameId))!;
        Assert.Equal((ScoreConfirmationStatus.Waiting, 2, ClockedTestFactory.Start.AddDays(3)), (asked.Status, asked.AskedSide, asked.AnswerBy));
        var ladder = await LadderOfAsync(game.Vic.Client, game.LeagueId);
        var onLadder = ladder.Divisions.Single().Games.Single().Score!;
        Assert.Equal((1, ScoreConfirmationStatus.Waiting, 2), (onLadder.Winner, onLadder.Confirmation, onLadder.AskedSide));
        Assert.Equal(1, ladder.Divisions.Single().Standings[0].Won);

        (await ConfirmAsync(game.Vic.Client, game.GameId, game.Vic.PlayerId, asked.Version)).EnsureSuccessStatusCode();

        var confirmed = (await ConfirmationAsync(game.Una.Client, game.GameId))!;
        Assert.Equal((ScoreConfirmationStatus.Confirmed, "Vic"), (confirmed.Status, confirmed.AnsweredBy));
        Assert.Equal(
            "nothing-to-answer",
            await ConflictTypeAsync(await ConfirmAsync(game.Vic.Client, game.GameId, game.Vic.PlayerId, confirmed.Version)));
    }

    [Fact]
    public async Task Only_the_side_asked_answers_and_the_side_that_entered_it_cant()
    {
        var game = await AskedAsync();
        var version = (await ConfirmationAsync(game.Una.Client, game.GameId))!.Version;

        Assert.Equal(
            "not-in-game",
            await ProblemTypeAsync(await ConfirmAsync(game.Una.Client, game.GameId, game.Una.PlayerId, version), HttpStatusCode.Forbidden));
        Assert.Equal(
            "not-in-game",
            await ProblemTypeAsync(await ConfirmAsync(game.Wes.Client, game.GameId, game.Wes.PlayerId, version), HttpStatusCode.Forbidden));
        Assert.Equal(HttpStatusCode.NotFound, (await ConfirmAsync(game.Una.Client, game.GameId, game.Vic.PlayerId, version)).StatusCode);
        Assert.Equal(ScoreConfirmationStatus.Waiting, await StatusAsync(game.Una.Client, game.GameId));
    }

    [Fact]
    public async Task With_no_answer_in_three_days_the_Score_stands_and_either_side_may_change_it_again()
    {
        var game = await AskedAsync();
        var asked = (await ConfirmationAsync(game.Vic.Client, game.GameId))!;
        var score = (await GameAsync(game.Vic.Client, game.GameId)).Score!.Version;
        Assert.Equal(
            "score-to-answer",
            await ConflictTypeAsync(await CorrectAsync(game.Vic.Client, game.GameId, game.Vic.PlayerId, score, [Set(2, 6)])));

        factory.Clock.Now = asked.AnswerBy;

        Assert.Null(await ConfirmationAsync(game.Vic.Client, game.GameId));
        Assert.Null((await LadderOfAsync(game.Vic.Client, game.LeagueId)).Divisions.Single().Games.Single().Score!.Confirmation);
        Assert.Equal(
            "nothing-to-answer",
            await ConflictTypeAsync(await ConfirmAsync(game.Vic.Client, game.GameId, game.Vic.PlayerId, asked.Version)));
        (await CorrectAsync(game.Vic.Client, game.GameId, game.Vic.PlayerId, score, [Set(2, 6)])).EnsureSuccessStatusCode();
        // It's Una's to confirm now.
        Assert.Equal(1, (await ConfirmationAsync(game.Una.Client, game.GameId))!.AskedSide);
    }

    [Fact]
    public async Task A_query_keeps_the_Score_and_the_side_that_entered_it_accepts_the_other()
    {
        var game = await QueriedAsync("We won the last game");

        var seen = (await GameAsync(game.Una.Client, game.GameId)).Score!;
        Assert.Equal((6, 2), (seen.Sets.Single().First, seen.Sets.Single().Second));
        var queried = seen.Confirmation!;
        Assert.Equal((ScoreConfirmationStatus.Queried, "Vic", "We won the last game"), (queried.Status, queried.AnsweredBy, queried.Note));
        Assert.Equal((6, 4), (queried.Proposed!.Sets.Single().First, queried.Proposed.Sets.Single().Second));
        Assert.Equal(
            "not-in-game",
            await ProblemTypeAsync(await AcceptAsync(game.Vic.Client, game.GameId, game.Vic.PlayerId, queried.Version), HttpStatusCode.Forbidden));

        (await AcceptAsync(game.Una.Client, game.GameId, game.Una.PlayerId, queried.Version)).EnsureSuccessStatusCode();

        var settled = await GameAsync(game.Vic.Client, game.GameId);
        Assert.Equal((6, 4), (settled.Score!.Sets.Single().First, settled.Score.Sets.Single().Second));
        Assert.Equal((ScoreConfirmationStatus.Confirmed, null), (settled.Score.Confirmation!.Status, settled.Score.Confirmation.Proposed));
        Assert.Equal((ScoreChangeKind.Accepted, "Una"), (settled.History[0].Kind, settled.History[0].By));
    }

    [Fact]
    public async Task Changing_a_queried_Score_asks_the_other_side_afresh()
    {
        var game = await QueriedAsync();
        var version = (await GameAsync(game.Una.Client, game.GameId)).Score!.Version;

        (await CorrectAsync(game.Una.Client, game.GameId, game.Una.PlayerId, version, [Set(6, 3)])).EnsureSuccessStatusCode();

        var asked = (await ConfirmationAsync(game.Vic.Client, game.GameId))!;
        Assert.Equal((ScoreConfirmationStatus.Waiting, 2, null), (asked.Status, asked.AskedSide, asked.Proposed));
    }

    [Fact]
    public async Task An_answer_to_a_Score_that_changed_meanwhile_is_refused()
    {
        var game = await AskedAsync();
        var asked = (await ConfirmationAsync(game.Vic.Client, game.GameId))!;
        var version = (await GameAsync(game.Una.Client, game.GameId)).Score!.Version;
        (await CorrectAsync(game.Una.Client, game.GameId, game.Una.PlayerId, version, [Set(6, 0)])).EnsureSuccessStatusCode();

        Assert.Equal(
            "score-changed",
            await ConflictTypeAsync(await ConfirmAsync(game.Vic.Client, game.GameId, game.Vic.PlayerId, asked.Version)));
        Assert.Equal(ScoreConfirmationStatus.Waiting, await StatusAsync(game.Vic.Client, game.GameId));
    }

    [Fact]
    public async Task Confirming_and_querying_at_once_keeps_one_answer_and_refuses_the_other()
    {
        var game = await AskedAsync();
        var version = (await ConfirmationAsync(game.Vic.Client, game.GameId))!.Version;

        var both = await Task.WhenAll(
            ConfirmAsync(game.Vic.Client, game.GameId, game.Vic.PlayerId, version),
            QueryAsync(game.Vic.Client, game.GameId, game.Vic.PlayerId, version, [Set(6, 4)]));

        Assert.Equal([HttpStatusCode.NoContent, HttpStatusCode.Conflict], both.Select(r => r.StatusCode).Order());
        Assert.Equal(
            both[0].IsSuccessStatusCode ? ScoreConfirmationStatus.Confirmed : ScoreConfirmationStatus.Queried,
            await StatusAsync(game.Vic.Client, game.GameId));
    }

    [Fact]
    public async Task A_query_is_checked_like_an_entry_and_differs_from_the_Score()
    {
        var game = await AskedAsync();
        var version = (await ConfirmationAsync(game.Vic.Client, game.GameId))!.Version;

        Assert.Equal(
            ["That's the score they entered. If it's right, confirm it."],
            (await ErrorsAsync(await QueryAsync(game.Vic.Client, game.GameId, game.Vic.PlayerId, version, [Set(6, 2)])))["sets"]);
        Assert.Contains(
            "sets[0]", (await ErrorsAsync(await QueryAsync(game.Vic.Client, game.GameId, game.Vic.PlayerId, version, [Set(6, 5)]))).Keys);
        Assert.Equal(
            """{"sets":[{"code":"same-score"}]}""",
            (await CodesAsync(await QueryAsync(game.Vic.Client, game.GameId, game.Vic.PlayerId, version, [Set(6, 2)]))).GetRawText());
        Assert.Equal(
            """{"note":[{"code":"note-too-long","limit":200}]}""",
            (await CodesAsync(await QueryAsync(game.Vic.Client, game.GameId, game.Vic.PlayerId, version, [Set(6, 4)], new string('x', 201)))).GetRawText());
        Assert.Equal(ScoreConfirmationStatus.Waiting, await StatusAsync(game.Vic.Client, game.GameId));
    }

    [Fact]
    public async Task A_Managers_word_settles_a_queried_Score_even_unchanged()
    {
        var game = await QueriedAsync();
        var version = (await GameAsync(game.Manager, game.GameId)).Score!.Version;

        (await OverrideAsync(game.Manager, game.GameId, version, [Set(6, 2)])).EnsureSuccessStatusCode();

        // The Players see it was settled, and not by one of them.
        var settled = (await ConfirmationAsync(game.Vic.Client, game.GameId))!;
        Assert.Equal((ScoreConfirmationStatus.Confirmed, null, null), (settled.Status, settled.AnsweredBy, settled.Proposed));
        Assert.Empty(settled.Turns);
        Assert.Equal(1, await ChangesAsync(game.GameId));
    }

    [Fact]
    public async Task A_Manager_changing_nothing_leaves_who_confirmed_it()
    {
        var game = await AskedAsync();
        var asked = (await ConfirmationAsync(game.Vic.Client, game.GameId))!;
        (await ConfirmAsync(game.Vic.Client, game.GameId, game.Vic.PlayerId, asked.Version)).EnsureSuccessStatusCode();
        var version = (await GameAsync(game.Manager, game.GameId)).Score!.Version;

        (await OverrideAsync(game.Manager, game.GameId, version, [Set(6, 2)])).EnsureSuccessStatusCode();
        Assert.Equal("Vic", (await ConfirmationAsync(game.Vic.Client, game.GameId))!.AnsweredBy);

        (await OverrideAsync(game.Manager, game.GameId, version, [Set(6, 1)])).EnsureSuccessStatusCode();
        Assert.Null((await ConfirmationAsync(game.Vic.Client, game.GameId))!.AnsweredBy);
    }

    [Fact]
    public async Task A_Substitute_answers_in_place_of_the_Player_they_stood_in_for()
    {
        var game = await SinglesAsync(OneSetOf6);
        (await SetConfirmScoresAsync(game.Manager, game.LeagueId, true)).EnsureSuccessStatusCode();
        await NameInDatabaseAsync(game.LeagueId, game.GameId, game.Vic.PlayerId, game.Wes.PlayerId);
        (await SubmitAsync(game.Una.Client, game.GameId, game.Una.PlayerId, [Set(6, 2)])).EnsureSuccessStatusCode();

        Assert.Equal(ScoreTurn.Answer, (await HomeAsync(game.Wes.Client, game.Wes.PlayerId)).StandingIn.Single().Turn);
        Assert.Null((await HomeAsync(game.Vic.Client, game.Vic.PlayerId)).Leagues.Single().Games.Single(g => g.GameId == game.GameId).Turn);
        var asked = (await ConfirmationAsync(game.Wes.Client, game.GameId))!;
        Assert.Equal([new PlayerScoreTurn(game.Wes.PlayerId, ScoreTurn.Answer)], asked.Turns);
        Assert.Empty((await ConfirmationAsync(game.Vic.Client, game.GameId))!.Turns);
        Assert.Equal(
            "not-in-game",
            await ProblemTypeAsync(await ConfirmAsync(game.Vic.Client, game.GameId, game.Vic.PlayerId, asked.Version), HttpStatusCode.Forbidden));

        (await ConfirmAsync(game.Wes.Client, game.GameId, game.Wes.PlayerId, asked.Version)).EnsureSuccessStatusCode();
        Assert.Equal("Wes", (await ConfirmationAsync(game.Una.Client, game.GameId))!.AnsweredBy);
    }

    [Fact]
    public async Task A_Score_a_Manager_records_isnt_asked_about()
    {
        var game = await SinglesAsync(OneSetOf6);
        (await SetConfirmScoresAsync(game.Manager, game.LeagueId, true)).EnsureSuccessStatusCode();

        (await RecordAsync(game.Manager, game.GameId, [Set(6, 2)])).EnsureSuccessStatusCode();

        Assert.Null(await ConfirmationAsync(game.Vic.Client, game.GameId));
    }

    [Fact]
    public async Task A_queried_Score_holds_up_the_Managers_close_until_its_settled_and_a_waiting_one_doesnt()
    {
        var game = await QueriedAsync();
        var screen = await CloseScreenAsync(game.Manager, game.LeagueId);
        Assert.Equal([game.GameId], screen.Awaiting.QueriedGameIds);
        Assert.Equal(1, (await HomeAsync(game.Una.Client, game.Una.PlayerId)).Leagues.Single().QueriedScores);
        var order = Order([.. screen.Divisions.Single().Standings.Select(s => s.TeamId)]);
        Task<HttpResponseMessage> Close() => CloseAsync(game.Manager, game.LeagueId, order, start: $"{Year}-08-01", end: $"{Year}-08-31");

        Assert.Equal("stage-queue-not-empty", await ConflictTypeAsync(await Close()));

        var version = (await GameAsync(game.Una.Client, game.GameId)).Score!.Version;
        (await CorrectAsync(game.Una.Client, game.GameId, game.Una.PlayerId, version, [Set(6, 3)])).EnsureSuccessStatusCode();
        Assert.Equal(ScoreConfirmationStatus.Waiting, await StatusAsync(game.Vic.Client, game.GameId));
        (await Close()).EnsureSuccessStatusCode();
        Assert.Null(await ConfirmationAsync(game.Vic.Client, game.GameId));
    }

    [Fact]
    public async Task An_auto_rolling_Stage_closes_with_a_queried_Score_as_entered()
    {
        var (manager, leagueId, players, teams) = await TwoDivisionsAsync(stageRoll: "Automatic");
        (await SetConfirmScoresAsync(manager, leagueId, true)).EnsureSuccessStatusCode();
        var ladder = await LadderOfAsync(manager, leagueId);
        var (top, bottom) = (ladder.Divisions[0].Games.Single().Id, ladder.Divisions[1].Games.Single().Id);
        (await SubmitAsync(players[1].Client, top, players[1].PlayerId, [Set(2, 6), Set(2, 6)])).EnsureSuccessStatusCode();
        (await SubmitAsync(players[3].Client, bottom, players[3].PlayerId, [Set(2, 6), Set(2, 6)])).EnsureSuccessStatusCode();
        var version = (await ConfirmationAsync(players[0].Client, top))!.Version;
        (await QueryAsync(players[0].Client, top, players[0].PlayerId, version, [Set(6, 2), Set(6, 2)])).EnsureSuccessStatusCode();

        factory.Clock.Now = new DateTimeOffset(Year, 7, 31, 23, 5, 0, TimeSpan.Zero);
        await RollAsync();

        var rolled = await LadderOfAsync(manager, leagueId);
        Assert.Equal(2, (int)rolled.Stage!.Number);
        Assert.Equal([teams[1], teams[3]], rolled.Divisions[0].Competitors.Select(c => c.TeamId));
    }

    [Fact]
    public async Task Once_a_League_stops_asking_what_was_asked_still_waits_and_a_changed_Score_doesnt()
    {
        var game = await AskedAsync();
        (await SetConfirmScoresAsync(game.Manager, game.LeagueId, false)).EnsureSuccessStatusCode();
        Assert.Equal(ScoreConfirmationStatus.Waiting, await StatusAsync(game.Vic.Client, game.GameId));

        var version = (await GameAsync(game.Una.Client, game.GameId)).Score!.Version;
        (await CorrectAsync(game.Una.Client, game.GameId, game.Una.PlayerId, version, [Set(6, 3)])).EnsureSuccessStatusCode();

        Assert.Null(await ConfirmationAsync(game.Vic.Client, game.GameId));
    }

    [Fact]
    public async Task Deleting_a_User_forgets_their_note_and_keeps_the_Score_they_gave()
    {
        var game = await QueriedAsync("Ring me about it");

        (await DeleteUserAsync(await UserIdAsync(game.Vic.Client))).EnsureSuccessStatusCode();

        var queried = (await ConfirmationAsync(game.Una.Client, game.GameId))!;
        Assert.Equal((ScoreConfirmationStatus.Queried, Player.FormerPlayerName, null), (queried.Status, queried.AnsweredBy, queried.Note));
        Assert.NotNull(queried.Proposed);
    }
}
