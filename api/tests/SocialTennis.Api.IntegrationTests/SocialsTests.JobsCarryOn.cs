using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Jobs;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// A nightly job whose work on one account or Club throws: the rest are still done, the job ends as failed, and the
/// next run does what was left. Here, since each job works on every row there is, and these tests have a database of
/// their own. The auto-roll's is <c>ScoreTests</c>'.
/// </summary>
public partial class SocialsTests
{
    [Fact]
    public async Task An_account_that_cant_be_deleted_doesnt_keep_the_others_or_the_guests_names()
    {
        var (clubId, manager) = await ClubAsync();
        factory.Clock.Now = start.AddMonths(-PurgeInactiveAccountsJob.Months - 1);
        var created = await CreatedAsync(manager, clubId);
        (await AddGuestAsync(manager, created.Id, created.FirstDate, new { name = "Old Guest" })).EnsureSuccessStatusCode();
        factory.Clock.Now = start;
        var players = new[] { (await MemberAsync(manager, clubId, "Gwen")).PlayerId, (await MemberAsync(manager, clubId, "Ray")).PlayerId };
        // Neither has signed in for 25 months. The job takes accounts by id: the first is the one the database refuses.
        var users = await InDatabaseAsync(async db =>
        {
            var due = db.Users.Where(u => db.Players.Any(p => p.UserId == u.Id && players.Contains(p.Id)));
            await due.ExecuteUpdateAsync(set => set.SetProperty(u => u.LastSignedInAt, (DateTimeOffset?)start.AddMonths(-PurgeInactiveAccountsJob.Months - 1)));
            return await due.OrderBy(u => u.Id).Select(u => u.Id).ToListAsync();
        });
        Task<List<Guid>> LeftAsync() => InDatabaseAsync(db => db.Users.Where(u => users.Contains(u.Id)).Select(u => u.Id).ToListAsync());
        Task<int> RunAsync() => JobRunner.RunAsync(factory.Services, "purge-inactive-accounts", CancellationToken.None);

        await using (await factory.RefusingWritesAsync("Users", "DELETE", $"""OLD."Id" = '{users[0]}'"""))
        {
            Assert.Equal(JobRunner.Failed, await RunAsync());
        }

        Assert.Equal([users[0]], await LeftAsync());
        Assert.Null(await InDatabaseAsync(db => db.SocialReplies.Where(r => r.SocialId == created.Id).Select(r => r.GuestName).SingleAsync()));

        // The next run deletes the one left.
        Assert.Equal(JobRunner.Succeeded, await RunAsync());
        Assert.Empty(await LeftAsync());
    }

    [Fact]
    public async Task A_Club_whose_Ratings_cant_all_be_stored_keeps_what_it_had_and_doesnt_keep_the_others_from_theirs()
    {
        // Two Clubs of two members and more, none with a Rating worked out yet. The job takes Clubs by id: in the
        // first, the database refuses the second Rating it's given.
        var clubs = new List<(Guid ClubId, HttpClient Manager)> { await ClubAsync(), await ClubAsync() };
        foreach (var (clubId, manager) in clubs)
        {
            await MemberAsync(manager, clubId, "Pat");
            await MemberAsync(manager, clubId, "Quin");
        }

        var clubIds = clubs.Select(c => c.ClubId).ToList();
        var first = await InDatabaseAsync(db => db.Clubs.Where(c => clubIds.Contains(c.Id)).OrderBy(c => c.Id).Select(c => c.Id).FirstAsync());
        var (stuck, other) = clubs[0].ClubId == first ? (clubs[0], clubs[1]) : (clubs[1], clubs[0]);

        await using (await factory.RefusingWritesAsync("ClubMemberships", "UPDATE", $"""OLD."ClubId" = '{stuck.ClubId}'""", allowed: 1))
        {
            Assert.Equal(JobRunner.Failed, await WorkOutRatingsAsync());
        }

        // Not one of the first Club's Ratings stayed, the one the database took neither.
        Assert.All((await WorkedOutAsync(stuck.Manager, stuck.ClubId)).Values, rating => Assert.Null(rating));
        Assert.All((await WorkedOutAsync(other.Manager, other.ClubId)).Values, rating => Assert.Equal(1_000, rating));

        Assert.Equal(JobRunner.Succeeded, await WorkOutRatingsAsync());
        Assert.All((await WorkedOutAsync(stuck.Manager, stuck.ClubId)).Values, rating => Assert.Equal(1_000, rating));
    }
}
