using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Games;

/// <summary>Commit it once written. Disposing it ends the transaction, and the lock with it.</summary>
public sealed class LockedGame(IDbContextTransaction transaction) : IAsyncDisposable
{
    public static Task<Guid?> LeagueOfAsync(TennisDbContext db, Guid gameId, CancellationToken cancellationToken) =>
        db.Games.Where(g => g.Id == gameId).Select(g => (Guid?)g.LeagueId).SingleOrDefaultAsync(cancellationToken);

    public static async Task<LockedGame?> LockAsync(TennisDbContext db, Guid gameId, CancellationToken cancellationToken)
    {
        if (await LeagueOfAsync(db, gameId, cancellationToken) is not { } leagueId)
        {
            return null;
        }

        var transaction = await LeagueResultsLock.BeginAsync(db, leagueId, cancellationToken);
        try
        {
            var game = await db.Games
                .Where(g => g.Id == gameId)
                .Select(g => new
                {
                    g.LeagueId,
                    g.Stage.League.ClubId,
                    g.Stage.Number,
                    g.Stage.StartDate,
                    LeagueEndDate = g.Stage.League.EndDate,
                    g.Stage.League.Club.TimeZone,
                    g.Stage.League.ScoreFormat,
                    g.Stage.League.ConfirmScores,
                    g.Date,
                    g.StartTime,
                    Scored = g.Score != null,
                    NotPlayed = g.VoidedAt != null,
                    StageClosed = g.Stage.ClosedAt != null,
                    SideWithdrawn = g.Sides.Any(s => s.Team.WithdrawnAt != null),
                })
                .SingleOrDefaultAsync(cancellationToken);
            if (game is null)
            {
                await transaction.DisposeAsync();
                return null;
            }

            return new LockedGame(transaction)
            {
                Id = gameId,
                LeagueId = game.LeagueId,
                ClubId = game.ClubId,
                StageNumber = game.Number,
                StageStart = game.StartDate,
                LeagueEnd = game.LeagueEndDate,
                TimeZone = game.TimeZone,
                ScoreFormat = game.ScoreFormat,
                ConfirmScores = game.ConfirmScores,
                Date = game.Date,
                StartTime = game.StartTime,
                State = new GameState(game.Scored, game.NotPlayed, game.StageClosed, game.SideWithdrawn),
            };
        }
        catch
        {
            await transaction.DisposeAsync();
            throw;
        }
    }

    public required Guid Id { get; init; }

    public required Guid LeagueId { get; init; }

    public required Guid ClubId { get; init; }

    public required int StageNumber { get; init; }

    public required DateOnly StageStart { get; init; }

    public required DateOnly LeagueEnd { get; init; }

    /// <summary>The Club's, for what day it is there (ADR-0016).</summary>
    public required string TimeZone { get; init; }

    public required ScoreFormat ScoreFormat { get; init; }

    public required bool ConfirmScores { get; init; }

    public required DateOnly? Date { get; init; }

    public required TimeOnly? StartTime { get; init; }

    public required GameState State { get; init; }

    public Task CommitAsync(CancellationToken cancellationToken) => transaction.CommitAsync(cancellationToken);

    public ValueTask DisposeAsync() => transaction.DisposeAsync();
}
