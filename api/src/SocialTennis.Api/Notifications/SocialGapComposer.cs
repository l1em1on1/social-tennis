using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials;

namespace SocialTennis.Api.Notifications;

/// <summary>
/// What a <see cref="SocialGap"/> says, on any channel: which week of which Social is short, by how many, and a link to
/// it. Read as it's sent: nothing when the gap is filled, or the week is over, off, or gone with its Social's end.
/// </summary>
public sealed class SocialGapComposer(TennisDbContext db, TimeProvider clock) : NotificationComposer<SocialGap>
{
    public override async Task<NotificationMessage?> ComposeAsync(SocialGap gap, CancellationToken cancellationToken)
    {
        var (socialId, date, courtsToFill) = gap;
        var now = clock.GetUtcNow();
        if (await SocialSchedule.ReadAsync(db, socialId, WeekRows.Around(now), cancellationToken) is not { Social.EndedAt: null } schedule
            || schedule.Weeks.Week(date, now) is not { Status: SocialSessionStatus.Open or SocialSessionStatus.Started } week)
        {
            return null;
        }

        var social = schedule.Social;
        var ticks = await db.SocialReplies
            .Where(r => r.SocialId == socialId && r.Date == date && r.Answer == SocialAnswer.In)
            .Select(r => r.HappyToPlaySingles)
            .ToListAsync(cancellationToken);
        var drawn = await db.SocialDraws.AnyAsync(d => d.SocialId == socialId && d.Date == date, cancellationToken);
        List<string>? lines = courtsToFill is { } courts
            ? drawn ? null : ShortOfACourt(week, ticks, courts, social.Club.Name)
            : await EmptyPlacesAsync(socialId, date, ticks.Count, social.Club.Name, cancellationToken);
        if (lines is null)
        {
            return null;
        }

        return new NotificationMessage(
            NotificationSubject.Gap(socialId, social.ClubId, date, courtsToFill),
            $"{social.Name} is short of players: {GameNews.When(date, null)}",
            "A social you run is short of players",
            lines,
            SocialPlaceNews.LinkTo(socialId, date),
            []);
    }

    /// <summary>The fewest more it takes: those happy to play singles, where only they would do.</summary>
    private static List<string>? ShortOfACourt(SocialWeek week, List<bool> ticks, int courts, string club)
    {
        int? Missing(bool ticked)
        {
            // A court takes four at most.
            for (var more = 0; more <= 4; more++)
            {
                var places = SocialPlaces.Of(week.Settings.Singles, week.Courts.Count, [.. ticks, .. Enumerable.Repeat(ticked, more)]);
                if (places.DoublesCourts + places.SinglesCourts >= courts)
                {
                    return more;
                }
            }

            return null;
        }

        if (Missing(ticked: true) is not { } missing || missing == 0)
        {
            return null;
        }

        var players = missing == 1 ? "One more player" : $"{missing} more players";
        var singles = missing == Missing(ticked: false) ? "" : ", happy to play singles,";
        return [$"Someone's off the list at {club}. {players}{singles} would fill the court again."];
    }

    private async Task<List<string>?> EmptyPlacesAsync(Guid socialId, DateOnly date, int ins, string club, CancellationToken cancellationToken)
    {
        var places = await db.SocialDrawPlaces
            .Where(p => p.SocialId == socialId && p.Date == date)
            .Select(p => p.EntryId != null)
            .ToListAsync(cancellationToken);
        var empty = places.Count(held => !held);
        if (empty == 0)
        {
            return null;
        }

        return
        [
            empty == 1 ? $"There's an empty place in the draw at {club}." : $"There are {empty} empty places in the draw at {club}.",
            ins > places.Count - empty
                ? "Someone's waiting, so you can give it to them."
                : "Nobody's waiting, so you'll need to find someone.",
        ];
    }
}
