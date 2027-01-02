using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Words;

namespace SocialTennis.Api.Notifications;

/// <summary>Nothing once it's confirmed or replaced: that has a later version.</summary>
public sealed class ChallengeScoreEnteredComposer(TennisDbContext db, TimeProvider clock) : NotificationComposer<ChallengeScoreEntered>
{
    public override async Task<NotificationMessage?> ComposeAsync(ChallengeScoreEntered entered, CancellationToken cancellationToken)
    {
        var news = await ChallengeNews.OfAsync(db, clock, entered.ChallengeId, cancellationToken);
        if (news?.Challenge is not { Score: { } score } challenge || score.Version != entered.Version)
        {
            return null;
        }

        var by = score.EnteredBy?.Name ?? GameWords.SomePlayer;
        var result = Result(challenge, score);
        return news.Message(score.AnswerBy is { } answerBy
            ? ChallengeWords.ScoreToConfirm(by, result, TimeZoneInfo.ConvertTime(answerBy, TimeZoneInfo.FindSystemTimeZoneById(challenge.Club.TimeZone)), news.Told)
            : ChallengeWords.ScoreQueried(by, result, news.Told));
    }

    private static string Result(Challenge challenge, ChallengeScore score)
    {
        var sets = ScoreLine.Of(challenge.ScoreFormat, score.Sets, score.Winner ?? 1);
        return score.Winner is { } winner
            ? GameWords.Result(ChallengeNews.Side(challenge, winner), sets, score.Retired)
            : ChallengeWords.Level(sets.Single());
    }
}
