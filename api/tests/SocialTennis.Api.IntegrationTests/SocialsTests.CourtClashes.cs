using System.Net;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// A court another Social of the Club has at the same time: a heads-up for those who run a Social, beside each court
/// they pick, which never stops a pick (ADR-0045). A Social's usual courts meet the others' usual courts on its
/// weekday; a week's meet what the others have on its date. Times meet when each starts before the other ends.
/// </summary>
public partial class SocialsTests
{
    /// <summary>Court clashes as "3: Mixed Doubles", by the court's number at the Club, in the order given.</summary>
    private static async Task<string[]> ClashesAsync(HttpClient manager, Guid clubId, IEnumerable<SocialCourtClash> clashes)
    {
        var numbers = (await CourtsOfAsync(manager, clubId)).ToDictionary(c => c.Id, c => c.Number);
        return [.. clashes.Select(c => $"{numbers[c.CourtId]}: {c.SocialName}")];
    }

    [Fact]
    public async Task A_Social_hears_of_another_with_its_usual_courts_on_its_weekday_at_hours_that_meet_its_own()
    {
        var (clubId, manager) = await ClubAsync();
        var sam = await SocialManagerAsync(manager, clubId, "Sam Social");
        var member = await MemberAsync(manager, clubId, "Mo Member");
        // Sam's, 19:00 to 21:00 on courts 1, 2 and 3; the others are the Club manager's, which Sam doesn't run.
        var night = await CreatedAsync(sam.Client, clubId, Settings("Club Night"));
        var five = await CourtIdsAsync(manager, clubId, 3, 5);
        await CreatedAsync(manager, clubId, With(Settings("Mixed Doubles"), ("startTime", "20:00"), ("endTime", "22:00"), ("courtIds", five)));
        // Back to back, on another weekday, and ended: none of them meets it.
        await CreatedAsync(manager, clubId, With(Settings("Juniors"), ("startTime", "17:00"), ("endTime", "19:00"), ("courts", 1)));
        await CreatedAsync(manager, clubId, With(Settings("Late Doubles"), ("startTime", "21:00"), ("endTime", "22:00"), ("courts", 1)));
        await CreatedAsync(manager, clubId, Settings("Next Day", Weekdays.Of(Today.AddDays(1))));
        var ended = await CreatedAsync(manager, clubId, Settings("Old Night"));
        (await manager.PostAsync($"/socials/{ended.Id}/end", null)).EnsureSuccessStatusCode();

        // Each of the other's courts, picked or not, since its managers' picks change before they save.
        Assert.Equal(["3: Mixed Doubles", "5: Mixed Doubles"], await ClashesAsync(manager, clubId, (await SocialAsync(sam.Client, night.Id)).CourtClashes));
        Assert.Equal(["3: Mixed Doubles", "5: Mixed Doubles"], await ClashesAsync(manager, clubId, (await SocialAsync(manager, night.Id)).CourtClashes));
        // A member isn't told.
        Assert.Empty((await SocialAsync(member.Client, night.Id)).CourtClashes);

        // Picking a court another has then is saved, and changes nothing about the heads-up.
        Assert.Equal(HttpStatusCode.NoContent, (await UpdateAsync(sam.Client, night.Id, With(Settings("Club Night"), ("courtIds", five)))).StatusCode);
        var social = await SocialAsync(sam.Client, night.Id);
        Assert.Equal([3, 5], Numbers(social.Courts));
        Assert.Equal(["3: Mixed Doubles", "5: Mixed Doubles"], await ClashesAsync(manager, clubId, social.CourtClashes));
    }

    [Fact]
    public async Task A_weeks_courts_hear_of_what_the_others_have_on_its_date_their_weeks_own_where_set_and_none_once_cancelled()
    {
        var (clubId, manager) = await ClubAsync();
        var member = await MemberAsync(manager, clubId, "Mo Member");
        // 19:00 to 21:00, the Club Night on courts 1, 2 and 3, and the Mixed Doubles on court 5.
        var night = await CreatedAsync(manager, clubId, Settings("Club Night"));
        var five = await CourtIdsAsync(manager, clubId, 5);
        var mix = await CreatedAsync(manager, clubId, With(Settings("Mixed Doubles"), ("courtIds", five)));

        // Next week the Mixed Doubles plays on court 2 instead; the week after, on its usual court 5.
        (await EditWeekAsync(manager, mix.Id, Week(1), With(WeekSettings(), ("courtIds", await CourtIdsAsync(manager, clubId, 2))))).EnsureSuccessStatusCode();
        Assert.Equal(["2: Mixed Doubles"], await ClashesAsync(manager, clubId, (await SessionAsync(manager, night.Id, Week(1))).CourtClashes));
        Assert.Equal(["5: Mixed Doubles"], await ClashesAsync(manager, clubId, (await SessionAsync(manager, night.Id, Week(2))).CourtClashes));

        // Cancelled, it has none.
        (await CancelAsync(manager, mix.Id, Week(3))).EnsureSuccessStatusCode();
        Assert.Empty((await SessionAsync(manager, night.Id, Week(3))).CourtClashes);

        // Its own times count where it has them, and so do the Night's week's: back to back, then meeting.
        (await EditWeekAsync(manager, mix.Id, Week(4), With(WeekSettings(), ("startTime", "21:00"), ("endTime", "22:00"), ("courtIds", five)))).EnsureSuccessStatusCode();
        Assert.Empty((await SessionAsync(manager, night.Id, Week(4))).CourtClashes);
        (await EditWeekAsync(manager, night.Id, Week(4), With(WeekSettings(), ("startTime", "20:00"), ("endTime", "22:00")))).EnsureSuccessStatusCode();
        Assert.Equal(["5: Mixed Doubles"], await ClashesAsync(manager, clubId, (await SessionAsync(manager, night.Id, Week(4))).CourtClashes));

        // Picking the court the Mixed Doubles has that week is saved, and the heads-up stays.
        Assert.Equal(
            HttpStatusCode.NoContent,
            (await EditWeekAsync(manager, night.Id, Week(1), With(WeekSettings(), ("courtIds", await CourtIdsAsync(manager, clubId, 2))))).StatusCode);
        var week = await SessionAsync(manager, night.Id, Week(1));
        Assert.Equal([2], Numbers(week.Courts));
        Assert.Equal(["2: Mixed Doubles"], await ClashesAsync(manager, clubId, week.CourtClashes));

        // A member isn't told.
        Assert.Empty((await SessionAsync(member.Client, night.Id, Week(1))).CourtClashes);
    }
}
