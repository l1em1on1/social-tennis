using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Challenges;
using SocialTennis.Api.Words;

namespace SocialTennis.Api.Notifications;

/// <summary>A Challenge as its news tells it. Each kind is told only while the Challenge is still in the state it's about.</summary>
internal sealed record ChallengeNews(Challenge Challenge, ChallengeState State, ChallengeTold Told)
{
    public static async Task<ChallengeNews?> OfAsync(
        TennisDbContext db, TimeProvider clock, Guid challengeId, CancellationToken cancellationToken)
    {
        var challenge = await db.Challenges
            .AsNoTracking()
            .Include(c => c.Club)
            .Include(c => c.CreatedBy)
            .Include(c => c.EndedBy)
            .Include(c => c.Players).ThenInclude(p => p.Player)
            .SingleOrDefaultAsync(c => c.Id == challengeId, cancellationToken);
        return challenge is null
            ? null
            : new ChallengeNews(
                challenge,
                challenge.StateOn(ClubCalendar.Today(challenge.Club.TimeZone, clock)),
                new ChallengeTold(Match(challenge), challenge.Club.Name, challenge.Date, challenge.StartTime, challenge.Court, challenge.Kind));
    }

    public NotificationMessage Message(MessageWords words) =>
        NotificationMessage.Of(words, NotificationSubject.Challenge(Challenge.Id), $"/challenges/{Challenge.Id}");

    private static string Match(Challenge challenge) => string.Join(
        " v ", ChallengeOrder.Of(challenge).GroupBy(p => p.Side).Select(side => string.Join(" & ", side.Select(p => p.Player.Name))));
}
