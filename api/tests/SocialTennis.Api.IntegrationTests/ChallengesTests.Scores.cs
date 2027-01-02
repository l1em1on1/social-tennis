using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Challenges.Contracts;

namespace SocialTennis.Api.IntegrationTests;

public sealed partial class ChallengesTests
{
    private static object[] Games(int first, int second) => [new { first, second }];

    private static Task<HttpResponseMessage> ScoreAsync(Person by, Guid id, object[] sets, uint? version = null, int? retirementWinner = null) =>
        by.Client.PutAsJsonAsync($"/challenges/{id}/players/{by.PlayerId}/score", new { sets, version, retirementWinner });

    private static async Task<ChallengeScoreView> ScoredAsync(Person by, Guid id, object[] sets, uint? version = null, int? retirementWinner = null)
    {
        Assert.Equal(HttpStatusCode.NoContent, (await ScoreAsync(by, id, sets, version, retirementWinner)).StatusCode);
        return (await SeenAsync(by, id)).Score!;
    }

    private static Task<HttpResponseMessage> ConfirmAsync(Person by, Guid id, uint version) =>
        by.Client.PutAsJsonAsync($"/challenges/{id}/players/{by.PlayerId}/score/confirmed", new { version });

    private static async Task<IEnumerable<Guid>> ResultsAsync(Person person, string query = "") =>
        (await person.Client.GetFromJsonAsync<GetPlayerChallengeResultsResponse>(
            $"/players/{person.PlayerId}/challenge-results{query}"))!.Challenges.Select(c => c.Id);

    private static async Task<Guid> OnAsync(Person by, Guid clubId, Person opponent, object? scoreFormat = null, DateOnly? date = null)
    {
        var id = await MadeAsync(by, clubId, Singles(opponent, date, scoreFormat: scoreFormat));
        await DoneAsync(opponent, id, "accepted");
        return id;
    }

    private async Task<(Guid ClubId, HttpClient Manager, Person Ann, Person Bob)> PairAsync()
    {
        var (clubId, manager) = await ClubAsync();
        return (clubId, manager, await MemberAsync(manager, clubId, "Ann"), await MemberAsync(manager, clubId, "Bob"));
    }

    [Fact]
    public async Task A_score_counts_only_once_the_other_side_confirms_it()
    {
        var (clubId, _, ann, bob) = await PairAsync();
        var id = await OnAsync(ann, clubId, bob, OneSet);

        var score = await ScoredAsync(ann, id, [new { first = 6, second = 5, firstTiebreak = 7, secondTiebreak = 3 }]);
        Assert.Equal(
            (1, 1, ann.PlayerId, ChallengeScoreStatus.Waiting),
            (score.Winner!.Value, score.EnteredSide, score.EnteredById!.Value, score.Status));
        Assert.Equal(new ScoreSet(6, 5, 7, 3), Assert.Single(score.Sets));
        Assert.Equal(ClockedTestFactory.Start.AddDays(3), score.AnswerBy);
        Assert.Equal([id], await ListedAsync(ann));
        Assert.Empty(await ResultsAsync(ann));

        Assert.Equal("nothing-to-answer", await ConflictTypeAsync(await ConfirmAsync(ann, id, score.Version)));
        Assert.Equal("score-changed", await ConflictTypeAsync(await ConfirmAsync(bob, id, score.Version + 1)));
        Assert.Equal(HttpStatusCode.NoContent, (await ConfirmAsync(bob, id, score.Version)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await ConfirmAsync(bob, id, score.Version)).StatusCode);

        var approved = (await SeenAsync(bob, id)).Score!;
        Assert.Equal(ChallengeScoreStatus.Approved, approved.Status);
        Assert.Empty(await ListedAsync(ann));
        Assert.Equal([id], await ResultsAsync(ann));
        foreach (var person in new[] { ann, bob })
        {
            Assert.Equal("game-scored", await ConflictTypeAsync(await ScoreAsync(person, id, Games(6, 0), approved.Version)));
        }
    }

    [Fact]
    public async Task With_no_answer_in_three_days_it_is_approved()
    {
        var (clubId, _, ann, bob) = await PairAsync();
        var id = await OnAsync(ann, clubId, bob);
        var score = await ScoredAsync(ann, id, Games(8, 8));
        Assert.Null(score.Winner);

        factory.Clock.Now = ClockedTestFactory.Start.AddDays(3).AddMinutes(-1);
        Assert.Empty(await ResultsAsync(bob));
        factory.Clock.Now = ClockedTestFactory.Start.AddDays(3);

        Assert.Equal([id], await ResultsAsync(bob));
        Assert.Empty(await ListedAsync(bob));
        Assert.Equal(ChallengeScoreStatus.Approved, (await SeenAsync(bob, id)).Score!.Status);
        Assert.Equal("game-scored", await ConflictTypeAsync(await ScoreAsync(bob, id, Games(7, 8), score.Version)));
    }

    [Fact]
    public async Task A_queried_score_goes_back_and_forth_until_one_side_confirms_however_long_it_takes()
    {
        var (clubId, _, ann, bob) = await PairAsync();
        var id = await OnAsync(ann, clubId, bob);
        var first = await ScoredAsync(ann, id, Games(10, 8));
        await InvalidAsync("sets", "same-score", ScoreAsync(bob, id, Games(10, 8), first.Version));

        var bobs = await ScoredAsync(bob, id, Games(8, 10), first.Version);
        Assert.Equal((ChallengeScoreStatus.Queried, 2, (DateTimeOffset?)null), (bobs.Status, bobs.EnteredSide, bobs.AnswerBy));
        Assert.Equal("score-changed", await ConflictTypeAsync(await ScoreAsync(ann, id, Games(9, 9), first.Version)));
        var anns = await ScoredAsync(ann, id, Games(9, 9), bobs.Version);
        var corrected = await ScoredAsync(ann, id, Games(9, 10), anns.Version);
        Assert.Equal((ChallengeScoreStatus.Queried, 1), (corrected.Status, corrected.EnteredSide));

        factory.Clock.Now = ClockedTestFactory.Start.AddDays(20);
        Assert.Empty(await ResultsAsync(ann));
        Assert.Equal([id], await ListedAsync(ann));
        Assert.Equal(HttpStatusCode.NoContent, (await ConfirmAsync(bob, id, corrected.Version)).StatusCode);
        Assert.Equal([id], await ResultsAsync(ann));
    }

    [Fact]
    public async Task Correcting_it_before_an_answer_gives_the_other_side_its_days_again()
    {
        var (clubId, _, ann, bob) = await PairAsync();
        var id = await OnAsync(ann, clubId, bob);
        var first = await ScoredAsync(ann, id, Games(10, 8));
        factory.Clock.Now = ClockedTestFactory.Start.AddDays(2);

        var corrected = await ScoredAsync(ann, id, Games(10, 9), first.Version);

        Assert.Equal((ChallengeScoreStatus.Waiting, ClockedTestFactory.Start.AddDays(5)), (corrected.Status, corrected.AnswerBy));
    }

    [Fact]
    public async Task Two_answers_at_once_cant_both_win()
    {
        var (clubId, _, ann, bob) = await PairAsync();
        var id = await OnAsync(ann, clubId, bob);
        var score = await ScoredAsync(ann, id, Games(10, 8));

        var answers = await Task.WhenAll(ConfirmAsync(bob, id, score.Version), ScoreAsync(bob, id, Games(8, 10), score.Version));

        Assert.Equal([HttpStatusCode.NoContent, HttpStatusCode.Conflict], answers.Select(a => a.StatusCode).Order());
    }

    [Fact]
    public async Task It_takes_a_score_from_its_date_once_everyone_said_yes()
    {
        var (clubId, _, ann, bob) = await PairAsync();
        var (unanswered, tomorrow) = (await MadeAsync(ann, clubId, Singles(bob)), await OnAsync(ann, clubId, bob, date: Today.AddDays(1)));
        var declined = await MadeAsync(ann, clubId, Singles(bob));
        await DoneAsync(bob, declined, "declined");

        Assert.Equal("challenge-not-yet", await ConflictTypeAsync(await ScoreAsync(ann, unanswered, Games(6, 4))));
        Assert.Equal("challenge-not-yet", await ConflictTypeAsync(await ScoreAsync(ann, tomorrow, Games(6, 4))));
        Assert.Equal("challenge-over", await ConflictTypeAsync(await ScoreAsync(ann, declined, Games(6, 4))));
        Assert.Equal("nothing-to-answer", await ConflictTypeAsync(await ConfirmAsync(bob, tomorrow, 1)));

        factory.Clock.Now = ClockedTestFactory.Start.AddDays(5);
        await ScoredAsync(bob, tomorrow, Games(6, 4));
    }

    [Fact]
    public async Task An_impossible_score_is_refused()
    {
        var (clubId, _, ann, bob) = await PairAsync();
        var (sets, games) = (await OnAsync(ann, clubId, bob, OneSet), await OnAsync(ann, clubId, bob));

        await InvalidAsync("sets[0]", "set-too-long", ScoreAsync(ann, sets, Games(7, 5)));
        await InvalidAsync("sets[0]", "set-unfinished", ScoreAsync(ann, sets, Games(4, 3)));
        await InvalidAsync("sets", "no-sets", ScoreAsync(ann, games, []));
        await InvalidAsync("sets", "games-out-of-range", ScoreAsync(ann, games, Games(100, 3)));
        await InvalidAsync("sets", "invalid", ScoreAsync(ann, games, [.. Games(6, 4), .. Games(6, 4)]));
        await InvalidAsync("sets", "invalid", ScoreAsync(ann, games, Games(6, 4), retirementWinner: 1));

        var retired = await ScoredAsync(ann, sets, Games(4, 3), retirementWinner: 2);
        Assert.Equal((2, true), (retired.Winner!.Value, retired.Retired));
    }

    [Fact]
    public async Task Once_scored_it_is_neither_moved_nor_cancelled_by_anyone_or_by_leaving_the_club()
    {
        var (clubId, _, ann, bob) = await PairAsync();
        var id = await OnAsync(ann, clubId, bob);
        await ScoredAsync(ann, id, Games(10, 8));

        Assert.Equal("game-scored", await ConflictTypeAsync(await PutAsync(bob, id, "cancelled")));
        Assert.Equal("game-scored", await ConflictTypeAsync(await ArrangeAsync(ann, id, Today.AddDays(1))));
        (await bob.Client.DeleteAsync($"/players/{bob.PlayerId}/clubs/{clubId}")).EnsureSuccessStatusCode();

        Assert.Equal(ChallengeState.On, (await SeenAsync(ann, id)).State);
    }

    [Fact]
    public async Task Only_its_players_score_it_and_only_the_holder_reads_the_results()
    {
        var (clubId, manager, ann, bob) = await PairAsync();
        var eve = await MemberAsync(manager, clubId, "Eve");
        var (first, second) = (await OnAsync(ann, clubId, bob), await OnAsync(ann, clubId, bob));
        Assert.Equal(HttpStatusCode.NotFound, (await ScoreAsync(eve, first, Games(6, 4))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await ScoreAsync(eve with { PlayerId = ann.PlayerId }, first, Games(6, 4))).StatusCode);
        foreach (var id in new[] { first, second })
        {
            await ConfirmAsync(bob, id, (await ScoredAsync(ann, id, Games(6, 4))).Version);
        }

        Assert.Equal(HttpStatusCode.NotFound, await StatusAsync(eve.Client, $"/players/{ann.PlayerId}/challenge-results"));
        Assert.Equal(HttpStatusCode.BadRequest, await StatusAsync(ann.Client, $"/players/{ann.PlayerId}/challenge-results?limit=51"));
        var (page1, page2) = (await ResultsAsync(ann, "?limit=1"), await ResultsAsync(ann, "?offset=1&limit=1"));
        Assert.Equal(new[] { first, second }.Order(), page1.Concat(page2).Order());
    }

    [Fact]
    public async Task The_nightly_job_keeps_an_approved_score_and_deletes_one_never_agreed()
    {
        var (clubId, _, ann, bob) = await PairAsync();
        var (unanswered, queried, unscored) = (await OnAsync(ann, clubId, bob), await OnAsync(ann, clubId, bob), await OnAsync(ann, clubId, bob));
        var agreed = await OnAsync(ann, clubId, bob);
        await ScoredAsync(ann, unanswered, Games(10, 8));
        await ScoredAsync(bob, queried, Games(8, 10), (await ScoredAsync(ann, queried, Games(10, 8))).Version);
        var bobs = await ScoredAsync(bob, agreed, Games(8, 10), (await ScoredAsync(ann, agreed, Games(10, 8))).Version);
        await ConfirmAsync(ann, agreed, bobs.Version);

        factory.Clock.Now = ClockedTestFactory.Start.AddDays(Challenge.DaysKept).AddMinutes(-1);
        await PurgeAsync();
        Assert.True(await IsKeptAsync(queried));
        factory.Clock.Now = ClockedTestFactory.Start.AddDays(Challenge.DaysKept + 2);
        await PurgeAsync();

        Assert.True(await IsKeptAsync(unanswered) && await IsKeptAsync(agreed));
        Assert.False(await IsKeptAsync(queried) || await IsKeptAsync(unscored));
    }

    [Fact]
    public async Task A_score_agreed_as_the_nightly_job_reaches_it_is_kept()
    {
        var (clubId, _, ann, bob) = await PairAsync();
        var id = await OnAsync(ann, clubId, bob);
        await ScoredAsync(bob, id, Games(8, 10), (await ScoredAsync(ann, id, Games(10, 8))).Version);
        factory.Clock.Now = ClockedTestFactory.Start.AddDays(Challenge.DaysKept + 2);

        await using var scope = factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<TennisDbContext>();
        await using var confirming = await AdvisoryLocks.BeginAsync(db, AdvisoryLock.Challenge, id, CancellationToken.None);
        var holder = await db.Database.SqlQuery<int>($"""SELECT pg_backend_pid() AS "Value" """).SingleAsync();
        (await db.Challenges.Include(c => c.Score).SingleAsync(c => c.Id == id)).Score!.ConfirmedAt = factory.Clock.Now;
        await db.SaveChangesAsync();
        var purge = PurgeAsync();
        await factory.WaitingOnAsync(holder);
        await confirming.CommitAsync();
        await purge;

        Assert.True(await IsKeptAsync(id));
    }
}
