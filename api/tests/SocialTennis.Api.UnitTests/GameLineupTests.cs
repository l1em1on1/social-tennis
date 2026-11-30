using SocialTennis.Api.Domain;

namespace SocialTennis.Api.UnitTests;

/// <summary>Who plays a League Game (#11): the Teams' members, minus anyone replaced, plus Substitutes; once recorded, the record.</summary>
public class GameLineupTests
{
    private static readonly Guid TeamA = Guid.NewGuid();
    private static readonly Guid TeamB = Guid.NewGuid();
    private static readonly Guid Ann = Guid.NewGuid();
    private static readonly Guid Bob = Guid.NewGuid();
    private static readonly Guid Cat = Guid.NewGuid();
    private static readonly Guid Dan = Guid.NewGuid();
    private static readonly Guid Sam = Guid.NewGuid();
    private static readonly Guid Sue = Guid.NewGuid();

    private static readonly GameLineup.Entry[] Doubles =
    [
        new(1, TeamA, Ann, "Ann", null, false),
        new(1, TeamA, Bob, "Bob", null, false),
        new(2, TeamB, Cat, "Cat", null, false),
        new(2, TeamB, Dan, "Dan", null, false),
    ];

    [Fact]
    public void With_nobody_replaced_the_regulars_play()
    {
        var lineup = new GameLineup(Doubles, []);

        Assert.Equal(Doubles, lineup.Plays);
        Assert.Empty(lineup.Substitutes);
        Assert.False(lineup.Recorded);
    }

    [Fact]
    public void A_Substitute_plays_in_the_place_of_the_regular_they_stand_in_for_who_stays_on_the_Team()
    {
        var samForBob = new GameLineup.Substitution(Bob, Sam, "Sam", Guid.NewGuid());

        var lineup = new GameLineup(Doubles, [samForBob]);

        Assert.Equal(
            [(1, TeamA, Ann, null), (1, TeamA, Sam, "Bob"), (2, TeamB, Cat, null), (2, TeamB, Dan, null)],
            lineup.Plays.Select(e => (e.Side, e.TeamId, e.PlayerId, e.SubFor)));
        Assert.Equal(samForBob.UserId, lineup.Plays[1].UserId);
        Assert.Equal(Bob, lineup.Plays[1].SubForPlayerId);
        Assert.True(lineup.PlaysIn(Sam));
        Assert.False(lineup.PlaysIn(Bob));
        Assert.True(lineup.IsRegular(Bob));
        Assert.False(lineup.IsRegular(Sam));
        Assert.Equal(1, lineup.RegularSideOf(Bob));
        Assert.Null(lineup.RegularSideOf(Sam));
    }

    [Fact]
    public void A_Substitute_for_someone_not_on_its_Teams_stands_in_for_nobody()
    {
        var lineup = new GameLineup(Doubles, [new GameLineup.Substitution(Guid.NewGuid(), Sam, "Sam", null)]);

        Assert.Equal(Doubles, lineup.Plays);
    }

    [Fact]
    public void Once_recorded_who_played_is_the_record_whatever_the_Substitutes_say_now()
    {
        GameLineup.Entry[] recorded =
        [
            new(1, TeamA, Ann, "Ann", null, false),
            new(1, TeamA, Sue, "Sue", null, false, Bob, "Bob"),
            new(2, TeamB, Cat, "Cat", null, false),
            new(2, TeamB, Dan, "Dan", null, false),
        ];

        var lineup = new GameLineup(Doubles, [new GameLineup.Substitution(Bob, Sam, "Sam", null)], recorded);

        Assert.Equal(recorded, lineup.Plays);
        Assert.True(lineup.Recorded);
        Assert.Equal([Sue], lineup.Substitutes.Select(e => e.PlayerId));
        // Regulars are who is on the Team, as before.
        Assert.Equal(Doubles, lineup.Regulars);
    }
}
