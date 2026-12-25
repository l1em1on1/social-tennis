namespace SocialTennis.Api.Domain;

/// <summary>
/// The places on one week of a Social, cut from the top of its list: how many of
/// the Ins play, on how many courts of each kind. The rest wait, in list order. Worked out on read, from the week's
/// courts and singles as they are, so the places follow when either changes.
/// </summary>
/// <remarks>
/// The web's planner works out the same cut while its managers can sort the list (<c>placesOf</c> in the web app's
/// <c>lib/social.ts</c>), and the bell asks the database whether a list fills so many courts
/// (<see cref="Notifications.NotificationInbox"/>): change one, change the others.
/// </remarks>
/// <param name="Playing">How many from the top of the list have a place.</param>
/// <param name="DoublesCourts">Courts of four.</param>
/// <param name="SinglesCourts">Courts of two.</param>
public sealed record SocialPlaces(int Playing, int DoublesCourts, int SinglesCourts)
{
    /// <summary>
    /// <list type="bullet">
    /// <item><b>Singles only:</b> two a court, as many courts as the list fills; one left over waits.</item>
    /// <item><b>Otherwise doubles courts come first,</b> four a court, as many as the list fills.</item>
    /// <item><b>With singles allowed,</b> when that leaves exactly two over and a court free, and at least two of the
    /// Ins said "Happy to play singles", anywhere on the list, that court is for singles and the two play.
    /// Those who ticked take turns on it, and the rest play doubles: who plays it in each round is the draw's
    /// (<see cref="SocialRounds"/>).</item>
    /// <item><b>Anyone else left over waits:</b> one or three, or two without a free court, or with fewer than two ticks.</item>
    /// </list>
    /// </summary>
    /// <param name="happyToPlaySingles">Each In, top of the list first: whether they said "Happy to play singles".</param>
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
