using System.Text.Json;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Games.Contracts;

namespace SocialTennis.Api.UnitTests;

/// <summary>
/// The Match read's answers (#289) on the wire: <see cref="GameRules"/>' answer to each operation, a refusal as its 409's
/// <c>type</c>, and none for an operation the caller has no role for. The rule itself is <see cref="GameRulesTests"/>'.
/// </summary>
public class GameOperationsTests
{
    [Fact]
    public void Each_operation_says_what_the_rule_does_a_refusal_as_its_type_and_none_when_it_isnt_theirs()
    {
        bool[] both = [false, true];
        var states = from scored in both
                     from notPlayed in both
                     from closed in both
                     from withdrawn in both
                     select new GameState(scored, notPlayed, closed, withdrawn);
        var callers = from plays in both from runs in both select new GameCaller(plays, runs);

        foreach (var state in states)
        {
            foreach (var caller in callers)
            {
                var wire = JsonSerializer.SerializeToElement(GameOperations.Of(state, caller), JsonSerializerOptions.Web);
                Assert.Equal(Enum.GetValues<GameOperation>().Length, wire.EnumerateObject().Count());
                foreach (var operation in Enum.GetValues<GameOperation>())
                {
                    var answer = GameRules.For(operation, state, caller);
                    var says = answer.Verdict switch
                    {
                        GameVerdict.Permitted => "permitted",
                        GameVerdict.AlreadySo => "already-so",
                        GameVerdict.NotYours => null,
                        _ => answer.Refusal!.Value.OnTheWire(),
                    };
                    // One field per operation, named as it is.
                    var field = wire.GetProperty(JsonNamingPolicy.CamelCase.ConvertName(operation.ToString()));
                    Assert.Equal(says, field.ValueKind is JsonValueKind.Null ? null : field.GetString());
                }
            }
        }
    }
}
