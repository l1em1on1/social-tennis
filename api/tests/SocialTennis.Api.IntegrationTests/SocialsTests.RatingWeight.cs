using System.Net;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// A Social's Rating weight (ADR-0044): how much its games count toward Rating, in full, half or not at all, which its
/// managers set while it keeps scores. Nothing reads it yet but its settings.
/// </summary>
public partial class SocialsTests
{
    [Fact]
    public async Task A_new_Social_counts_half_toward_Rating_and_its_manager_makes_it_full_or_none()
    {
        var (clubId, manager) = await ClubAsync();
        var kept = With(Settings(), ("keepScores", true));
        var created = await CreatedAsync(manager, clubId, kept);
        Assert.Equal(SocialRatingWeight.Half, (await SocialAsync(manager, created.Id)).RatingWeight);

        Assert.Equal(HttpStatusCode.NoContent, (await UpdateAsync(manager, created.Id, With(kept, ("ratingWeight", "Full")))).StatusCode);
        Assert.Equal(SocialRatingWeight.Full, (await SocialAsync(manager, created.Id)).RatingWeight);
        Assert.Equal(HttpStatusCode.NoContent, (await UpdateAsync(manager, created.Id, With(kept, ("ratingWeight", "None")))).StatusCode);
        Assert.Equal(SocialRatingWeight.None, (await SocialAsync(manager, created.Id)).RatingWeight);

        // Set from the start too.
        var full = await CreatedAsync(manager, clubId, With(kept, ("ratingWeight", "Full")));
        Assert.Equal(SocialRatingWeight.Full, (await SocialAsync(manager, full.Id)).RatingWeight);
    }

    [Fact]
    public async Task A_Socials_Rating_weight_is_kept_while_it_keeps_no_scores_and_back_unchanged_when_it_does()
    {
        var (clubId, manager) = await ClubAsync();
        var full = With(Settings(), ("keepScores", true), ("ratingWeight", "Full"));
        var created = await CreatedAsync(manager, clubId, full);

        // Its settings page hides the weight with scores off, and sends it as it was.
        Assert.Equal(HttpStatusCode.NoContent, (await UpdateAsync(manager, created.Id, With(full, ("keepScores", false)))).StatusCode);
        var off = await SocialAsync(manager, created.Id);
        Assert.Equal((false, SocialRatingWeight.Full), (off.KeepScores, off.RatingWeight));

        Assert.Equal(HttpStatusCode.NoContent, (await UpdateAsync(manager, created.Id, full)).StatusCode);
        var on = await SocialAsync(manager, created.Id);
        Assert.Equal((true, SocialRatingWeight.Full), (on.KeepScores, on.RatingWeight));
    }

    [Fact]
    public async Task A_Rating_weight_other_than_full_half_or_none_is_refused()
    {
        var (clubId, manager) = await ClubAsync();
        var created = await CreatedAsync(manager, clubId, With(Settings(), ("keepScores", true)));

        Assert.Equal(["ratingWeight"], await ErrorKeysAsync(await CreateAsync(manager, clubId, With(Settings(), ("ratingWeight", 0)))));
        Assert.Equal(["ratingWeight"], await ErrorKeysAsync(await UpdateAsync(manager, created.Id, With(Settings(), ("ratingWeight", 4)))));
        Assert.Equal(HttpStatusCode.BadRequest, (await UpdateAsync(manager, created.Id, With(Settings(), ("ratingWeight", "Quarter")))).StatusCode);
        Assert.Equal(SocialRatingWeight.Half, (await SocialAsync(manager, created.Id)).RatingWeight);
    }
}
