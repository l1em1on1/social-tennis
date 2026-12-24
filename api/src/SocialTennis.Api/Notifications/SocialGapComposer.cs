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
        var (socialId, date, insToFill) = gap;
        var now = clock.GetUtcNow();
        if (await SocialSchedule.ReadAsync(db, socialId, WeekRows.Around(now), cancellationToken) is not { Social.EndedAt: null } schedule
            || schedule.Weeks.Week(date, now) is not { Status: SocialSessionStatus.Open or SocialSessionStatus.Started } week)
        {
            return null;
        }

        var social = schedule.Social;
        var ins = await db.SocialReplies.CountAsync(
            r => r.SocialId == socialId && r.Date == date && r.Answer == SocialAnswer.In, cancellationToken);
        var drawn = await db.SocialDraws.AnyAsync(d => d.SocialId == socialId && d.Date == date, cancellationToken);
        List<string>? lines = insToFill is { } wanted
            ? drawn ? null : ShortOfACourt(wanted - ins, social.Club.Name)
            : await EmptyPlacesAsync(socialId, date, ins, social.Club.Name, cancellationToken);
        if (lines is null)
        {
            return null;
        }

        var day = GameNews.When(date, null);
        return new NotificationMessage(
            NotificationSubject.Gap(socialId, social.ClubId, date, insToFill),
            $"{social.Name} is short of players: {day}, {GameNews.Times(week.Settings.StartTime, week.Settings.EndTime)}",
            "A social you run is short of players",
            lines,
            SocialPlaceNews.LinkTo(socialId, date),
            []);
    }

    private static List<string>? ShortOfACourt(int missing, string club) => missing switch
    {
        <= 0 => null,
        1 => [$"Someone's off the list at {club}. One more player would fill the court again."],
        _ => [$"Someone's off the list at {club}. {missing} more players would fill the court again."],
    };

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
