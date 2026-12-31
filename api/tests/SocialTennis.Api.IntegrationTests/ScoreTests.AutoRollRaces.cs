using System.Net;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Leagues;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>What the automatic close does with whatever changes just before it, and with a Stage only a Manager can close.</summary>
public partial class ScoreTests
{
    private static DateTimeOffset JustAfterJuly => new(Year, 7, 31, 23, 5, 0, TimeSpan.Zero);

    /// <summary>The change gets the League's lock first, with the job already waiting behind it.</summary>
    private async Task<HttpResponseMessage> JustBeforeTheRollAsync(Guid leagueId, AdvisoryLock contended, Func<Task<HttpResponseMessage>> change)
    {
        factory.Clock.Now = JustAfterJuly;
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<TennisDbContext>();
        await using var held = await AdvisoryLocks.BeginAsync(db, contended, leagueId, CancellationToken.None);
        var holder = await db.Database.SqlQuery<int>($"""SELECT pg_backend_pid() AS "Value" """).SingleAsync();
        var changing = change();
        await factory.WaitingOnAsync(holder);
        var rolling = RollAsync();
        await factory.WaitingOnAsync(holder, waiters: 2);
        await held.CommitAsync();
        await rolling;
        return await changing;
    }

    /// <summary>Whether each of the League's Stages has closed, first to last.</summary>
    private async Task<List<bool>> StagesClosedAsync(Guid leagueId)
    {
        using var scope = factory.Services.CreateScope();
        return await scope.ServiceProvider.GetRequiredService<TennisDbContext>().Stages
            .Where(s => s.LeagueId == leagueId).OrderBy(s => s.Number).Select(s => s.ClosedAt != null).ToListAsync();
    }

    /// <summary>In each Division the second beats the first.</summary>
    private async Task<(HttpClient Manager, Guid LeagueId, Guid[] Teams)> TwoScoredDivisionsAsync(string? endDate = null)
    {
        var (manager, leagueId, players, teams) = await TwoDivisionsAsync(endDate, stageRoll: "Automatic");
        var divisions = (await LadderOfAsync(manager, leagueId)).Divisions;
        (await SubmitAsync(players[1].Client, divisions[0].Games.Single().Id, players[1].PlayerId, [Set(2, 6), Set(2, 6)])).EnsureSuccessStatusCode();
        (await SubmitAsync(players[3].Client, divisions[1].Games.Single().Id, players[3].PlayerId, [Set(2, 6), Set(2, 6)])).EnsureSuccessStatusCode();
        return (manager, leagueId, teams);
    }

    [Fact]
    public async Task A_Manager_who_closes_a_Stage_just_before_the_roll_opens_the_only_next_one()
    {
        var (manager, leagueId, teams) = await TwoScoredDivisionsAsync();

        var closed = await JustBeforeTheRollAsync(leagueId, AdvisoryLock.LeagueEntry, () => CloseAsync(
            manager, leagueId, Order([teams[1], teams[0]], [teams[3], teams[2]]), start: $"{Year}-08-01", end: $"{Year}-08-31"));

        Assert.Equal(HttpStatusCode.NoContent, closed.StatusCode);
        Assert.Equal([true, false], await StagesClosedAsync(leagueId));
    }

    [Fact]
    public async Task A_tie_answered_differently_just_before_the_roll_is_never_closed_by_the_old_answer()
    {
        var (manager, leagueId, players, teams, _) = await LevelForLastAsync("Automatic");
        (await MarkAsync(players[1], leagueId, 1, "Down", teams[1])).EnsureSuccessStatusCode();

        // Dan says Cat goes down instead.
        (await JustBeforeTheRollAsync(leagueId, AdvisoryLock.LeagueEntry, () => MarkAsync(players[3], leagueId, 1, "Down", teams[2]))).EnsureSuccessStatusCode();

        Assert.Equal([true, false], await StagesClosedAsync(leagueId));
        Assert.Equal(
            [[teams[0], teams[1], teams[3], teams[4]], [teams[2], teams[5], teams[6], teams[7]]],
            (await LadderOfAsync(manager, leagueId)).Divisions.Select(d => d.Competitors.Select(c => c.TeamId).ToArray()));
    }

    [Fact]
    public async Task A_Score_that_makes_a_new_tie_just_before_the_roll_holds_the_Stage_up()
    {
        var (_, leagueId, players, teams, top) = await LevelForLastAsync("Automatic");
        (await MarkAsync(players[1], leagueId, 1, "Down", teams[1])).EnsureSuccessStatusCode();
        var game = PairedGame(top, teams, 0, 1);
        var version = (await GameAsync(players[0].Client, game.Id)).Score!.Version;

        // Cat and Dan are level for last without Bob, so his mark no longer settles it.
        (await JustBeforeTheRollAsync(
            leagueId, AdvisoryLock.LeagueResults, () => CorrectAsync(players[0].Client, game.Id, players[0].PlayerId, version, [Set(6, 3)]))).EnsureSuccessStatusCode();

        Assert.Equal([false], await StagesClosedAsync(leagueId));
    }

    [Fact]
    public async Task The_auto_roll_job_leaves_a_Stage_that_needs_a_replacement_to_its_Manager()
    {
        // Without Ann, who goes down, Division 2 would be Cal alone.
        var (manager, leagueId, teams) = await TwoScoredDivisionsAsync();
        (await manager.PutAsync($"/leagues/{leagueId}/teams/{teams[0]}/withdrawal", null)).EnsureSuccessStatusCode();
        factory.Clock.Now = JustAfterJuly;

        await RollAsync();

        Assert.Equal([false], await StagesClosedAsync(leagueId));
    }

    [Fact]
    public async Task The_auto_roll_job_closes_the_last_Stage_and_opens_none()
    {
        var (_, leagueId, _) = await TwoScoredDivisionsAsync(endDate: $"{Year}-07-31");
        factory.Clock.Now = JustAfterJuly;

        await RollAsync();

        Assert.Equal([true], await StagesClosedAsync(leagueId));
    }

    [Fact]
    public async Task A_ladder_read_twice_in_one_piece_of_work_counts_a_Score_corrected_in_between()
    {
        var game = await SinglesAsync(OneSetOf6);
        (await SubmitAsync(game.Una.Client, game.GameId, game.Una.PlayerId, [Set(6, 2)])).EnsureSuccessStatusCode();
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<TennisDbContext>();
        var stageId = await db.Stages.Where(s => s.LeagueId == game.LeagueId).Select(s => s.Id).SingleAsync();
        async Task<int> LostByTheWinnerAsync() =>
            (await StageLadder.BuildAsync(db, stageId, factory.Clock.Now, CancellationToken.None))!.Divisions.Single().Standings[0].GamesAgainst;

        Assert.Equal(2, await LostByTheWinnerAsync());
        var version = (await GameAsync(game.Una.Client, game.GameId)).Score!.Version;
        (await CorrectAsync(game.Una.Client, game.GameId, game.Una.PlayerId, version, [Set(6, 4)])).EnsureSuccessStatusCode();

        Assert.Equal(4, await LostByTheWinnerAsync());
    }
}
