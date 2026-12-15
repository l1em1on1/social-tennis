using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using SocialTennis.Api.Data;
using SocialTennis.Api.Jobs;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>The auto-roll job when one League's close throws: the other Leagues still roll, and the job ends as failed.</summary>
public partial class ScoreTests
{
    [Fact]
    public async Task A_League_whose_close_fails_doesnt_keep_the_other_Leagues_from_rolling()
    {
        // Two auto-rolling Leagues with every Game scored. The job takes Leagues by id: the first is the one whose
        // Stage the database refuses to close.
        var leagues = new List<(HttpClient Manager, Guid LeagueId)>();
        foreach (var _ in Enumerable.Range(0, 2))
        {
            var (manager, leagueId, players, _) = await TwoDivisionsAsync(stageRoll: "Automatic");
            var ladder = await LadderOfAsync(manager, leagueId);
            (await SubmitAsync(players[1].Client, ladder.Divisions[0].Games.Single().Id, players[1].PlayerId, [Set(2, 6), Set(2, 6)])).EnsureSuccessStatusCode();
            (await SubmitAsync(players[3].Client, ladder.Divisions[1].Games.Single().Id, players[3].PlayerId, [Set(2, 6), Set(2, 6)])).EnsureSuccessStatusCode();
            leagues.Add((manager, leagueId));
        }

        var leagueIds = leagues.Select(l => l.LeagueId).ToList();
        Guid first;
        await using (var scope = factory.Services.CreateAsyncScope())
        {
            first = await scope.ServiceProvider.GetRequiredService<TennisDbContext>().Leagues
                .Where(l => leagueIds.Contains(l.Id)).OrderBy(l => l.Id).Select(l => l.Id).FirstAsync();
        }

        var (stuck, other) = leagues[0].LeagueId == first ? (leagues[0], leagues[1]) : (leagues[1], leagues[0]);
        async Task<int> StageOfAsync((HttpClient Manager, Guid LeagueId) league) => (int)(await LadderOfAsync(league.Manager, league.LeagueId)).Stage!.Number;
        factory.Clock.Now = new DateTimeOffset(Year, 7, 31, 23, 5, 0, TimeSpan.Zero);

        await using (await factory.RefusingWritesAsync("Stages", "UPDATE", $"""OLD."LeagueId" = '{stuck.LeagueId}'"""))
        {
            Assert.Equal(JobRunner.Failed, await JobRunner.RunAsync(factory.Services, "auto-roll", CancellationToken.None));
        }

        Assert.Equal((1, 2), (await StageOfAsync(stuck), await StageOfAsync(other)));

        // The next run rolls the one left.
        await RollAsync();
        Assert.Equal(2, await StageOfAsync(stuck));
    }
}
