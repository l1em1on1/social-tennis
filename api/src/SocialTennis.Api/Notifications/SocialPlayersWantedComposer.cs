using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials;

namespace SocialTennis.Api.Notifications;

/// <summary>
/// Kept as worded, so it says nothing that stops being true when the draw is removed or the times change.
/// </summary>
public sealed class SocialPlayersWantedComposer(TennisDbContext db, TimeProvider clock) : NotificationComposer<SocialPlayersWanted>
{
    public override async Task<NotificationMessage?> ComposeAsync(SocialPlayersWanted wanted, CancellationToken cancellationToken)
    {
        var (socialId, date) = wanted;
        var now = clock.GetUtcNow();
        if (await SocialSchedule.ReadAsync(db, socialId, WeekRows.Around(now), cancellationToken) is not { Social.EndedAt: null } schedule
            || schedule.Weeks.Week(date, now) is not { Status: SocialSessionStatus.Open })
        {
            return null;
        }

        var social = schedule.Social;
        var drawn = await db.SocialDraws.AnyAsync(d => d.SocialId == socialId && d.Date == date, cancellationToken);
        return new NotificationMessage(
            NotificationSubject.Opening(socialId, date),
            $"{social.Name} needs players: {GameNews.When(date, null)}",
            "A social needs players",
            [
                $"Can you play? It's at {social.Club.Name}. See the times, and say if you're in.",
                .. drawn ? ["While there's a draw, you wait until whoever runs it gives you a place."] : Array.Empty<string>(),
            ],
            new NotificationLink("See the week", $"/socials/{socialId}/weeks/{date:yyyy-MM-dd}"),
            []);
    }
}
