using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// The migration that adds Substitutes (#11) records who played every Game already scored: its Teams'
/// members, as there were no Substitutes before it. On a database of its own: the shared one is only ever
/// at the latest.
/// </summary>
public class SubstitutesMigrationTests(AuthTestFactory factory) : IClassFixture<AuthTestFactory>
{
    private const string Before = "20261130193130_SubstitutesAllowed";

    [Fact]
    public async Task Every_Game_already_scored_is_recorded_as_played_by_its_Teams_members()
    {
        await using var world = await MigrationDatabase.CreateAsync(factory);
        var db = world.Db;
        var migrator = db.GetService<IMigrator>();
        await migrator.MigrateAsync();

        // A started doubles League with two Games between the same two Teams, one of them scored. Made at the
        // latest schema, then taken back to before Substitutes, which drops their tables and keeps the rest.
        var at = DateTimeOffset.UtcNow;
        var club = new Club { Id = Guid.NewGuid(), Name = "Backfill Club" };
        var league = new League
        {
            Id = Guid.NewGuid(),
            ClubId = club.Id,
            Name = "Backfill League",
            Type = LeagueType.DoublesMix,
            Structure = LeagueStructure.Divisional,
            StartDate = new DateOnly(2026, 7, 1),
            EndDate = new DateOnly(2026, 9, 30),
            StageLength = new StageLength(1, StageLengthUnit.Months),
            StageRoll = StageRoll.Manual,
            ScoreFormat = new ScoreFormat(6, 1, false),
            CreatedAt = at,
        };
        var players = Enumerable.Range(0, 4).Select(i => new Player { Id = Guid.NewGuid(), Name = $"Player {i}", CreatedAt = at }).ToList();
        var teams = Enumerable.Range(0, 2).Select(_ => new Team { Id = Guid.NewGuid(), LeagueId = league.Id, CreatedAt = at }).ToList();
        var stage = new Stage { Id = Guid.NewGuid(), LeagueId = league.Id, Number = 1, StartDate = league.StartDate, EndDate = new DateOnly(2026, 7, 31), OpenedAt = at };
        Game GameOf() => new()
        {
            Id = Guid.NewGuid(),
            LeagueId = league.Id,
            StageId = stage.Id,
            Division = 1,
            Sides =
            [
                new GameSide { LeagueId = league.Id, Side = 1, TeamId = teams[0].Id },
                new GameSide { LeagueId = league.Id, Side = 2, TeamId = teams[1].Id },
            ],
        };
        var (scored, unscored) = (GameOf(), GameOf());
        db.AddRange(club, league, stage, scored, unscored);
        db.AddRange(players);
        db.AddRange(teams);
        db.LeagueParticipants.AddRange(players.Select((p, i) => new LeagueParticipant
        {
            LeagueId = league.Id,
            PlayerId = p.Id,
            JoinedAt = at,
            TeamId = teams[i / 2].Id,
        }));
        db.Scores.Add(new Score
        {
            GameId = scored.Id,
            LeagueId = league.Id,
            PlayedOn = new DateOnly(2026, 7, 10),
            Sets = [new ScoreSet(6, 2, null, null)],
            Winner = 1,
            SubmittedAt = at,
        });
        await db.SaveChangesAsync();
        db.ChangeTracker.Clear();

        await migrator.MigrateAsync(Before);
        await migrator.MigrateAsync();

        var recorded = await db.GamesPlayed.Select(p => new { p.GameId, p.PlayerId, p.Side, p.TeamId, p.ReplacedPlayerId }).ToListAsync();
        Assert.All(recorded, p => Assert.Equal(scored.Id, p.GameId));
        Assert.All(recorded, p => Assert.Null(p.ReplacedPlayerId));
        Assert.Equal(
            players.Select((p, i) => (p.Id, i / 2 + 1, teams[i / 2].Id)).Order(),
            recorded.Select(p => (p.PlayerId, p.Side, p.TeamId)).Order());
    }
}
