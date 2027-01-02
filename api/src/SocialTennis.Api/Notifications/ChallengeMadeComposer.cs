using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Words;

namespace SocialTennis.Api.Notifications;

public sealed class ChallengeMadeComposer(TennisDbContext db, TimeProvider clock) : NotificationComposer<ChallengeMade>
{
    public override async Task<NotificationMessage?> ComposeAsync(ChallengeMade news, CancellationToken cancellationToken) =>
        await ChallengeNews.OfAsync(db, clock, news.ChallengeId, cancellationToken) is { State: ChallengeState.Waiting } challenge
            ? challenge.Message(ChallengeWords.Made(challenge.Challenge.CreatedBy.Name, challenge.Told))
            : null;
}
