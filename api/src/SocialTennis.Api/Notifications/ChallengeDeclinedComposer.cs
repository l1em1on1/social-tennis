using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Words;

namespace SocialTennis.Api.Notifications;

public sealed class ChallengeDeclinedComposer(TennisDbContext db, TimeProvider clock) : NotificationComposer<ChallengeDeclined>
{
    public override async Task<NotificationMessage?> ComposeAsync(ChallengeDeclined news, CancellationToken cancellationToken) =>
        await ChallengeNews.OfAsync(db, clock, news.ChallengeId, cancellationToken) is { State: ChallengeState.Declined } challenge
            ? challenge.Message(ChallengeWords.Declined(challenge.Challenge.EndedBy?.Name ?? GameWords.SomePlayer, challenge.Told))
            : null;
}
