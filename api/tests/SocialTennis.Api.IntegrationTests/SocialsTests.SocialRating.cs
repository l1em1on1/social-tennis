using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;
using SocialTennis.Api.Jobs;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>The arithmetic is RatingReplayTests'.</summary>
public partial class SocialsTests
{
    /// <summary>In the list's order: "A 1620", or "Lou -" for none.</summary>
    private static async Task<string> SocialRatingsAsync(HttpClient client, Guid socialId) =>
        string.Join(", ", (await InsAsync(client, socialId, Today)).Select(e => $"{e.Name.Split(' ')[0]} {(e.SocialRating is { } rating ? $"{rating}" : "-")}"));

    /// <summary>Lou is a guest, and the game is round 1's "AL-BC".</summary>
    private static async Task<Guid> DrawnWithLouAsync(HttpClient manager, Guid socialId)
    {
        (await AddGuestAsync(manager, socialId, Today, new { name = "Lou Guest" })).EnsureSuccessStatusCode();
        await MadeDrawAsync(manager, socialId, Today);
        var round = (await DrawAsync(manager, socialId, Today)).Rounds[0];
        Assert.Equal("AL-BC", Show(round));
        return round.Games[0].Id;
    }

    [Fact]
    public async Task Each_night_every_Social_gets_ratings_from_its_own_games_in_full_whatever_they_count_toward_the_Clubs()
    {
        // Two Socials with the same people, neither of whose games count in full toward the Club's Rating: half, and none.
        var (clubId, manager, first, people) = await DrawingAsync("ABC", "", ("keepScores", true));
        var second = (await CreatedAsync(manager, clubId, With(Settings("Second Social"), ("keepScores", true), ("ratingWeight", "None")))).Id;
        foreach (var person in people.Values)
        {
            await RepliedAsync(person, second, Today, "In");
        }

        var firstGame = await DrawnWithLouAsync(manager, first);
        var secondGame = await DrawnWithLouAsync(manager, second);
        factory.Clock.Now = London(Today, 19, 15);

        // Everyone at 1,500, A and Lou win: in full in the Social, and as half a game toward the Club's Rating.
        await ScoredAsync(manager, first, Today, firstGame, 6, 2);
        Assert.Equal("A -, B -, C -, Lou -", await SocialRatingsAsync(manager, first));
        Assert.Equal(JobRunner.Succeeded, await WorkOutRatingsAsync());
        Assert.Equal("A 1620, B 1380, C 1380, Lou -", await SocialRatingsAsync(manager, first));
        Assert.Equal("A -, B -, C -, Lou -", await SocialRatingsAsync(manager, second));
        var club = await WorkedOutAsync(manager, clubId);
        Assert.Equal(new int?[] { 1_564, 1_436, 1_436 }, "ABC".Select(p => club[people[p].PlayerId]));

        // The second's game, 0–6, moves its own ratings alone.
        await ScoredAsync(manager, second, Today, secondGame, 0, 6);
        Assert.Equal(JobRunner.Succeeded, await WorkOutRatingsAsync());
        Assert.Equal("A 1620, B 1380, C 1380, Lou -", await SocialRatingsAsync(manager, first));
        Assert.Equal("A 1380, B 1620, C 1620, Lou -", await SocialRatingsAsync(manager, second));
        Assert.Equal(club.OrderBy(r => r.Key), (await WorkedOutAsync(manager, clubId)).OrderBy(r => r.Key));

        // The first's score corrected to 2–6: the next run follows it.
        var version = (await GameAsync(manager, first, Today, 1, 1)).Score!.Version;
        await ScoredAsync(manager, first, Today, firstGame, 2, 6, version);
        Assert.Equal(JobRunner.Succeeded, await WorkOutRatingsAsync());
        Assert.Equal("A 1380, B 1620, C 1620, Lou -", await SocialRatingsAsync(manager, first));

        // Scored 0–0, it's a game nobody played: no number, rather than a start.
        version = (await GameAsync(manager, first, Today, 1, 1)).Score!.Version;
        await ScoredAsync(manager, first, Today, firstGame, 0, 0, version);
        Assert.Equal(JobRunner.Succeeded, await WorkOutRatingsAsync());
        Assert.Equal("A -, B -, C -, Lou -", await SocialRatingsAsync(manager, first));
    }

    [Fact]
    public async Task A_Socials_past_doubles_count_toward_its_own_ratings_with_its_scored_games_and_no_other_Socials()
    {
        var (clubId, manager, social, people) = await DrawingAsync("ABC", "", ("keepScores", true));
        var other = (await CreatedAsync(manager, clubId, With(Settings("Second Social"), ("keepScores", true)))).Id;
        await RepliedAsync(people['A'], other, Today, "In");
        var game = await DrawnWithLouAsync(manager, social);
        var admin = await factory.AdminClientAsync();
        var date = InWords(Today.AddDays(-7));
        // The Club's own file is no Social's, and a singles game counts only toward the Club's Ratings.
        await SavedAsync(clubId, new TestWorkbook().Sheet("Doubles results", DoublesHeaders, Doubles(date, "B", "C", "A", "Nell Oak", 6, 3)));
        var upload = await SocialPreviewAsync(clubId, social, new TestWorkbook()
            .Sheet("Doubles results", DoublesHeaders, Doubles(date, "A", "C", "B", "Nell Oak", 6, 2))
            .Sheet("Singles results", SinglesHeaders, [date, "B", "C", 6, 1]));
        Assert.Equal(JobRunner.Succeeded, await WorkOutRatingsAsync());
        Assert.Equal("A -, B -, C -, Lou -", await SocialRatingsAsync(manager, social));

        var path = $"/clubs/{clubId}/past-results/{upload}?socialId={social}";
        (await SaveAsync(clubId, upload, socialId: social)).EnsureSuccessStatusCode();
        Assert.Equal(JobRunner.Succeeded, await WorkOutRatingsAsync());
        Assert.Equal("A 1620, B 1380, C 1620, Lou -", await SocialRatingsAsync(manager, social));
        Assert.Equal("A -", await SocialRatingsAsync(manager, other));

        factory.Clock.Now = London(Today, 19, 15);
        await ScoredAsync(manager, social, Today, game, 6, 2);
        Assert.Equal(JobRunner.Succeeded, await WorkOutRatingsAsync());
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<TennisDbContext>();
            Assert.Equal([2, 2, 2], await db.SocialRatings.Where(r => r.SocialId == social).Select(r => r.Games).ToListAsync());
        }

        (await admin.DeleteAsync(path)).EnsureSuccessStatusCode();
        Assert.Equal(JobRunner.Succeeded, await WorkOutRatingsAsync());
        Assert.Equal("A 1620, B 1380, C 1380, Lou -", await SocialRatingsAsync(manager, social));
    }

    [Fact]
    public async Task Members_see_the_ratings_there_only_once_its_managers_show_them_and_never_how_many_games_the_others_are_from()
    {
        var shown = With(Settings(), ("keepScores", true), ("showRatingsToMembers", true));
        var (clubId, manager, socialId, people) = await DrawingAsync("ABC", "", ("keepScores", true));
        // B is at Level 2, so starts at 1,300: the guest Lou and A, at 1,500, beat a Side at 1,400.
        (await manager.PutAsJsonAsync($"/clubs/{clubId}/members/{people['B'].PlayerId}/level", new { level = 2 })).EnsureSuccessStatusCode();
        await factory.WorkedOutAsync(clubId, people['B'].PlayerId, 2_999);
        var gameId = await DrawnWithLouAsync(manager, socialId);
        factory.Clock.Now = London(Today, 19, 15);
        await ScoredAsync(manager, socialId, Today, gameId, 6, 2);
        Assert.Equal(JobRunner.Succeeded, await WorkOutRatingsAsync());

        // Expected to win, they gain less than from an even game.
        const string ratings = "A 1594, B 1206, C 1406, Lou -";
        Assert.Equal(ratings, await SocialRatingsAsync(manager, socialId));
        Assert.Equal([1, 1, 1, 0], (await InsAsync(manager, socialId, Today)).Select(e => e.Details!.SocialGames));

        // Off to start: a member sees nobody's, their own included.
        const string none = "A -, B -, C -, Lou -";
        Assert.False((await SocialAsync(manager, socialId)).ShowRatingsToMembers);
        Assert.Equal(none, await SocialRatingsAsync(people['C'].Client, socialId));
        Assert.Empty((await SocialAsync(people['C'].Client, socialId)).YourRatings);

        // Members can't switch it on.
        Assert.Equal(HttpStatusCode.Forbidden, (await UpdateAsync(people['C'].Client, socialId, shown)).StatusCode);
        Assert.Equal(none, await SocialRatingsAsync(people['C'].Client, socialId));

        // On, a member sees the same numbers, and no other detail: the Club's Rating still reaches no Player.
        Assert.Equal(HttpStatusCode.NoContent, (await UpdateAsync(manager, socialId, shown)).StatusCode);
        Assert.True((await SocialAsync(manager, socialId)).ShowRatingsToMembers);
        Assert.Equal(ratings, await SocialRatingsAsync(people['C'].Client, socialId));
        Assert.All(await InsAsync(people['C'].Client, socialId, Today), entry => Assert.Null(entry.Details));
        // On the Social, their own, with how many games it's from; someone with none there gets nothing.
        var yours = Assert.Single((await SocialAsync(people['C'].Client, socialId)).YourRatings);
        Assert.Equal(new YourSocialRating(people['C'].PlayerId, "C", 1_406, 1), yours);
        var dan = await MemberAsync(manager, clubId, "Dan");
        Assert.Empty((await SocialAsync(dan.Client, socialId)).YourRatings);

        // Nobody else: not another Club's manager, nor, once it's invitation only, a member who isn't invited.
        var (_, elsewhere) = await ClubAsync();
        Assert.False((await elsewhere.GetAsync($"/socials/{socialId}/sessions/{Iso(Today)}")).IsSuccessStatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await UpdateAsync(manager, socialId, With(shown, ("invitationOnly", true)))).StatusCode);
        Assert.False((await dan.Client.GetAsync($"/socials/{socialId}/sessions/{Iso(Today)}")).IsSuccessStatusCode);
        Assert.False((await dan.Client.GetAsync($"/socials/{socialId}")).IsSuccessStatusCode);
    }

    [Fact]
    public async Task A_rating_in_a_Social_goes_with_the_membership_and_isnt_shown_while_the_Social_keeps_no_scores()
    {
        var (clubId, manager, socialId, people) = await DrawingAsync("ABC", "", ("keepScores", true), ("showRatingsToMembers", true));
        var gameId = await DrawnWithLouAsync(manager, socialId);
        factory.Clock.Now = London(Today, 19, 15);
        await ScoredAsync(manager, socialId, Today, gameId, 6, 2);
        Assert.Equal(JobRunner.Succeeded, await WorkOutRatingsAsync());
        Assert.Equal("A 1620, B 1380, C 1380, Lou -", await SocialRatingsAsync(manager, socialId));

        // A leaves the Club: theirs goes there and then, and isn't worked out again, while the others still played them.
        (await manager.DeleteAsync($"/clubs/{clubId}/members/{people['A'].PlayerId}")).EnsureSuccessStatusCode();
        Assert.Equal("A -, B 1380, C 1380, Lou -", await SocialRatingsAsync(manager, socialId));
        Assert.Equal(JobRunner.Succeeded, await WorkOutRatingsAsync());
        Assert.Equal("A -, B 1380, C 1380, Lou -", await SocialRatingsAsync(manager, socialId));
        Assert.Single((await SocialAsync(people['B'].Client, socialId)).YourRatings);

        // It stops keeping scores, so shows none, and has them back when it does again.
        Assert.Equal(HttpStatusCode.NoContent, (await UpdateAsync(manager, socialId, With(Settings(), ("showRatingsToMembers", true)))).StatusCode);
        Assert.Equal("A -, B -, C -, Lou -", await SocialRatingsAsync(manager, socialId));
        Assert.Empty((await SocialAsync(people['B'].Client, socialId)).YourRatings);
        Assert.Equal(HttpStatusCode.NoContent, (await UpdateAsync(manager, socialId, With(Settings(), ("keepScores", true), ("showRatingsToMembers", true)))).StatusCode);
        Assert.Equal("A -, B 1380, C 1380, Lou -", await SocialRatingsAsync(manager, socialId));
    }

    [Fact]
    public async Task A_first_Level_is_where_the_rating_in_a_Social_starts_and_a_later_one_leaves_it_alone()
    {
        var (clubId, manager, socialId, people) = await DrawingAsync("ABC", "", ("keepScores", true));
        var gameId = await DrawnWithLouAsync(manager, socialId);
        factory.Clock.Now = London(Today, 19, 15);
        await ScoredAsync(manager, socialId, Today, gameId, 6, 2);
        Assert.Equal(JobRunner.Succeeded, await WorkOutRatingsAsync());
        Assert.Equal("A 1620, B 1380, C 1380, Lou -", await SocialRatingsAsync(manager, socialId));

        // C's first Level waits for the next run, which replays C's games from it. So does putting it right that day.
        async Task LevelAsync(char name, int level) =>
            (await manager.PutAsJsonAsync($"/clubs/{clubId}/members/{people[name].PlayerId}/level", new { level })).EnsureSuccessStatusCode();
        await LevelAsync('C', 1);
        await LevelAsync('C', 5);
        await LevelAsync('A', 3);
        Assert.Equal("A 1620, B 1380, C 1380, Lou -", await SocialRatingsAsync(manager, socialId));
        Assert.Equal(JobRunner.Succeeded, await WorkOutRatingsAsync());
        Assert.Equal("A 1675, B 1325, C 1725, Lou -", await SocialRatingsAsync(manager, socialId));

        // The next day, down to 1: C has played, so nothing moves, then or in the next run.
        factory.Clock.Now = London(Today.AddDays(1), 9, 0);
        await LevelAsync('C', 1);
        Assert.Equal("A 1675, B 1325, C 1725, Lou -", await SocialRatingsAsync(manager, socialId));
        Assert.Equal(JobRunner.Succeeded, await WorkOutRatingsAsync());
        Assert.Equal("A 1675, B 1325, C 1725, Lou -", await SocialRatingsAsync(manager, socialId));
    }

    /// <summary>As a nightly run would have.</summary>
    private async Task RatedInSocialAsync(Guid clubId, Guid socialId, params (Person Person, int Rating, int Games)[] ratings)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<TennisDbContext>();
        db.SocialRatings.AddRange(ratings.Select(r => new SocialRating
        {
            SocialId = socialId,
            PlayerId = r.Person.PlayerId,
            ClubId = clubId,
            Rating = r.Rating,
            Games = r.Games,
        }));
        await db.SaveChangesAsync();
    }

    [Fact]
    public async Task Its_draws_go_by_its_own_rating_once_switched_on_for_whoever_has_ten_games_there()
    {
        // By the Club's Rating, A is the strongest and D the weakest, 3,000 down to 2,997. In the Social it's the other
        // way round, but A has a game too few there to count.
        var kept = With(Settings(), ("keepScores", true));
        var (clubId, manager, socialId, people) = await DrawingAsync("ABCD", "", ("keepScores", true));
        await RatedInSocialAsync(
            clubId, socialId, (people['A'], 2_700, 9), (people['B'], 2_900, 10), (people['C'], 3_050, 10), (people['D'], 3_100, 40));

        async Task<string> DrawnAsync()
        {
            await MadeDrawAsync(manager, socialId, Today);
            return (await RoundsAsync(manager, socialId, Today))[0];
        }

        async Task<IEnumerable<int>> ReadAsync() => (await InsAsync(manager, socialId, Today)).Select(e => e.Details!.Rating);

        // Off to start: the Club's.
        Assert.False((await SocialAsync(manager, socialId)).DrawsUseSocialRating);
        Assert.Equal("AD-BC", await DrawnAsync());

        // On: D, C, then A by the Club's 3,000, then B. Its managers see the number each is drawn by.
        var on = With(kept, ("drawsUseSocialRating", true));
        Assert.Equal(HttpStatusCode.NoContent, (await UpdateAsync(manager, socialId, on)).StatusCode);
        Assert.True((await SocialAsync(manager, socialId)).DrawsUseSocialRating);
        Assert.Equal("DB-CA", await DrawnAsync());
        Assert.Equal([3_000, 2_900, 3_050, 3_100], await ReadAsync());

        // It stops keeping scores: the switch is kept, and the draw goes by the Club's again.
        Assert.Equal(HttpStatusCode.NoContent, (await UpdateAsync(manager, socialId, With(on, ("keepScores", false)))).StatusCode);
        Assert.True((await SocialAsync(manager, socialId)).DrawsUseSocialRating);
        Assert.Equal("AD-BC", await DrawnAsync());
        Assert.Equal([3_000, 2_999, 2_998, 2_997], await ReadAsync());
    }
}
