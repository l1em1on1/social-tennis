using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using SocialTennis.Api.Features.Auth.Contracts;
using SocialTennis.Api.Features.Games.Contracts;
using Answer = SocialTennis.Api.Features.Games.Contracts.GameOperationAnswer;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// What a Game's Match read says the signed-in User may do with it (#289): a Player's operations to someone with a
/// Player in it, a Manager's to someone who runs its League, each as the write would answer, and nothing to anyone
/// else. The rule is checked cell by cell in <c>GameRulesTests</c>; these check the read asks it about this Game and
/// this User.
/// </summary>
public partial class ScoreTests
{
    [Fact]
    public async Task A_Game_tells_its_Players_and_Managers_what_each_may_do_with_it_and_anyone_else_nothing()
    {
        var game = await SinglesAsync(OneSetOf6);

        // Una plays in it: a Player's operations, and none of a Manager's.
        Assert.Equal(
            new GameOperations(Answer.Permitted, Answer.NotScored, Answer.Permitted, null, null, null, null),
            (await GameAsync(game.Una.Client, game.GameId)).Operations);
        // The Club's Manager runs the League and has no Player in the Game.
        Assert.Equal(
            new GameOperations(null, null, null, Answer.Permitted, Answer.NotScored, Answer.Permitted, Answer.AlreadySo),
            (await GameAsync(game.Manager, game.GameId)).Operations);
        // Wes is in the League, so he sees the Game, but he isn't in it and runs nothing.
        Assert.Equal(
            new GameOperations(null, null, null, null, null, null, null),
            (await GameAsync(game.Wes.Client, game.GameId)).Operations);

        // Una runs the League too (#220): both.
        var una = (await game.Una.Client.GetFromJsonAsync<GetCurrentUserResponse>("/auth/me"))!;
        (await game.Manager.PutAsync($"/leagues/{game.LeagueId}/managers/{una.UserId}", null)).EnsureSuccessStatusCode();
        Assert.Equal(
            new GameOperations(Answer.Permitted, Answer.NotScored, Answer.Permitted, Answer.Permitted, Answer.NotScored, Answer.Permitted, Answer.AlreadySo),
            (await GameAsync(game.Una.Client, game.GameId)).Operations);
    }

    [Fact]
    public async Task A_Game_marked_not_played_says_so_to_its_Players_and_lets_its_Managers_only_undo_it()
    {
        var game = await SinglesAsync(OneSetOf6);
        (await VoidAsync(game.Manager, game.GameId)).EnsureSuccessStatusCode();

        Assert.Equal(
            new GameOperations(Answer.NotPlayed, Answer.NotPlayed, Answer.NotPlayed, null, null, null, null),
            (await GameAsync(game.Una.Client, game.GameId)).Operations);
        // Marking it again changes nothing; undoing it is what's left.
        Assert.Equal(
            new GameOperations(null, null, null, Answer.NotPlayed, Answer.NotPlayed, Answer.AlreadySo, Answer.Permitted),
            (await GameAsync(game.Manager, game.GameId)).Operations);
    }

    [Fact]
    public async Task A_Game_scored_before_its_Stage_closed_says_why_each_write_would_be_refused_as_the_write_does()
    {
        var game = await SinglesAsync(OneSetOf6);
        (await SubmitAsync(game.Una.Client, game.GameId, game.Una.PlayerId, [Set(6, 1)])).EnsureSuccessStatusCode();
        await CloseStageAsync(game.LeagueId);

        Assert.Equal(
            new GameOperations(Answer.AlreadyScored, Answer.StageClosed, Answer.AlreadyScored, null, null, null, null),
            (await GameAsync(game.Vic.Client, game.GameId)).Operations);
        // A Manager still overrides it.
        Assert.Equal(
            new GameOperations(null, null, null, Answer.AlreadyScored, Answer.Permitted, Answer.AlreadyScored, Answer.StageClosed),
            (await GameAsync(game.Manager, game.GameId)).Operations);

        // On the wire, the refusal is the type of the 409 the write gives.
        var read = await game.Vic.Client.GetFromJsonAsync<JsonElement>($"/games/{game.GameId}");
        var version = read.GetProperty("score").GetProperty("version").GetUInt32();
        var corrected = await CorrectAsync(game.Vic.Client, game.GameId, game.Vic.PlayerId, version, [Set(1, 6)]);
        Assert.Equal(
            read.GetProperty("operations").GetProperty("correctScore").GetString(),
            await ProblemTypeAsync(corrected, HttpStatusCode.Conflict));
    }
}
