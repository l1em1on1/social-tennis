using SocialTennis.Api.Domain;

namespace SocialTennis.Api.UnitTests;

public class ScoreConfirmationTests
{
    private static readonly DateTimeOffset AnswerBy = new(2027, 7, 14, 12, 0, 0, TimeSpan.Zero);

    private static readonly ScoreValue Theirs = new() { PlayedOn = new DateOnly(2027, 7, 10), Sets = [new ScoreSet(4, 6, null, null)], Winner = 2 };

    private static ScoreConfirmation Asked() => new() { AskedSide = 2, AnswerBy = AnswerBy };

    [Fact]
    public void With_no_answer_it_waits_until_the_time_to_answer_is_up_and_then_the_Score_stands()
    {
        Assert.Equal(ScoreConfirmationStatus.Waiting, Asked().StatusAt(AnswerBy.AddTicks(-1), stageClosed: false));
        Assert.Null(Asked().StatusAt(AnswerBy, stageClosed: false));
    }

    [Fact]
    public void A_query_waits_for_as_long_as_the_Stage_is_open()
    {
        var queried = Asked();
        queried.Query(Guid.NewGuid(), Theirs, " It was our set ", AnswerBy.AddDays(-1));

        Assert.Equal(ScoreConfirmationStatus.Queried, queried.StatusAt(AnswerBy.AddDays(30), stageClosed: false));
        Assert.Null(queried.StatusAt(AnswerBy.AddDays(-1), stageClosed: true));
        Assert.Equal("It was our set", queried.Note);
    }

    [Fact]
    public void Confirming_after_a_query_takes_the_query_back_and_holds_once_the_Stage_has_closed()
    {
        var confirmation = Asked();
        confirmation.Query(Guid.NewGuid(), Theirs, "It was our set", AnswerBy.AddDays(-2));

        confirmation.Agree(Guid.NewGuid(), AnswerBy.AddDays(-1));

        Assert.Equal(ScoreConfirmationStatus.Confirmed, confirmation.StatusAt(AnswerBy.AddDays(30), stageClosed: true));
        Assert.Equal((null, null), (confirmation.Proposed, confirmation.Note));
    }

    [Fact]
    public void Nothing_waits_once_the_Stage_has_closed() =>
        Assert.Null(Asked().StatusAt(AnswerBy.AddDays(-1), stageClosed: true));
}
