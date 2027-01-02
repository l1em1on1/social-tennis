using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Words;

namespace SocialTennis.Api.Notifications;

/// <summary>Nothing once it has changed again: that change took back what was told before it.</summary>
public sealed class ChallengeChangedComposer(TennisDbContext db, TimeProvider clock) : NotificationComposer<ChallengeChanged>
{
    public override async Task<NotificationMessage?> ComposeAsync(ChallengeChanged changed, CancellationToken cancellationToken)
    {
        var news = await ChallengeNews.OfAsync(db, clock, changed.ChallengeId, cancellationToken);
        if (news is not { State: ChallengeState.Waiting or ChallengeState.On, Challenge: var challenge }
            || (challenge.Date, challenge.StartTime, challenge.Court) != (changed.Date, changed.StartTime, changed.Court))
        {
            return null;
        }

        var changedBy = challenge.Players.SingleOrDefault(p => p.PlayerId == changed.ChangedById)?.Player.Name;
        return news.Message(ChallengeWords.Changed(changedBy ?? GameWords.SomePlayer, news.Told, news.State is ChallengeState.Waiting));
    }
}
