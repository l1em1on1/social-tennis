using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Words;

namespace SocialTennis.Api.Notifications;

public sealed class ChallengeCancelledComposer(TennisDbContext db, TimeProvider clock) : NotificationComposer<ChallengeCancelled>
{
    public override async Task<NotificationMessage?> ComposeAsync(ChallengeCancelled news, CancellationToken cancellationToken) =>
        await ChallengeNews.OfAsync(db, clock, news.ChallengeId, cancellationToken) is { State: ChallengeState.Cancelled } challenge
            ? challenge.Message(ChallengeWords.Cancelled(challenge.Challenge.EndedBy?.Name, challenge.Told))
            : null;
}
