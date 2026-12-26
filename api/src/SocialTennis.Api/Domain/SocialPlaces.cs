namespace SocialTennis.Api.Domain;

/// <summary>
/// Cut from the top of the list, on read, so the places follow when the courts or singles change. The web's planner
/// works out the same (placesOf in lib/social.ts), and the bell asks the database whether a list fills so many courts
/// (<see cref="Notifications.NotificationInbox"/>): change one, change the others.
/// </summary>
public sealed record SocialPlaces(int Playing, int DoublesCourts, int SinglesCourts)
{
    /// <summary>
    /// On a week of singles only, two a court. Otherwise doubles courts come first, four a court. With singles allowed,
    /// when exactly two are left over with a court free, and at least two of the Ins ticked "Happy to play singles",
    /// anywhere on the list, that court is for singles: those who ticked take turns on it. Anyone else left over waits.
    /// </summary>
    public static SocialPlaces Of(SocialSingles singles, int courts, IReadOnlyList<bool> happyToPlaySingles)
    {
        var count = happyToPlaySingles.Count;
        if (singles == SocialSingles.Only)
        {
            var singlesCourts = Math.Min(courts, count / 2);
            return new SocialPlaces(singlesCourts * 2, 0, singlesCourts);
        }

        var doublesCourts = Math.Min(courts, count / 4);
        var placed = doublesCourts * 4;
        // Two over and a court free place everyone, so the ticks counted are everyone's.
        if (singles == SocialSingles.Allowed
            && doublesCourts < courts
            && count - placed == 2
            && happyToPlaySingles.Count(ticked => ticked) >= 2)
        {
            return new SocialPlaces(placed + 2, doublesCourts, 1);
        }

        return new SocialPlaces(placed, doublesCourts, 0);
    }
}
