using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Words;

namespace SocialTennis.Api.Notifications;

public sealed class ChallengeOnComposer(TennisDbContext db, TimeProvider clock) : NotificationComposer<ChallengeOn>
{
    public override async Task<NotificationMessage?> ComposeAsync(ChallengeOn news, CancellationToken cancellationToken) =>
        await ChallengeNews.OfAsync(db, clock, news.ChallengeId, cancellationToken) is { State: ChallengeState.On } challenge
            ? challenge.Message(ChallengeWords.On(challenge.Told))
            : null;
}
