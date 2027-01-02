using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Clubs;

/// <summary>Count results once per court or match, separately from the people who played.</summary>
internal sealed class ClubStats
{
    private readonly Dictionary<Guid, PlayerStats> players = [];
    private int results;
    private int games;

    public void CountResult(int first, int second)
    {
        results++;
        games += first + second;
    }

    public void Played(Guid id, string name, bool yours, int outcome, int won, int lost)
    {
        var row = players.GetValueOrDefault(id) ?? new PlayerStats(name, yours, 0, 0, 0, 0, 0);
        players[id] = row with
        {
            Wins = row.Wins + (outcome > 0 ? 1 : 0),
            Draws = row.Draws + (outcome == 0 ? 1 : 0),
            Losses = row.Losses + (outcome < 0 ? 1 : 0),
            GamesFor = row.GamesFor + won,
            GamesAgainst = row.GamesAgainst + lost,
        };
    }

    public async Task AddMatchesAsync(IQueryable<GamePlayed> lineup, Guid userId, CancellationToken cancellationToken)
    {
        // GamesPlayed keeps the actual lineup, including substitutes and previous partners.
        var played = await lineup
            .Where(p => p.Game.VoidedAt == null && p.Game.Score != null)
            .Select(p => new
            {
                p.GameId,
                p.Game.Stage.League.ScoreFormat,
                p.Game.Score!.Sets,
                p.Game.Score.Winner,
                p.Side,
                p.PlayerId,
                PlayerName = p.Player.Name,
                Yours = p.Player.UserId == userId,
            }).ToListAsync(cancellationToken);
        foreach (var match in played.GroupBy(p => p.GameId))
        {
            var score = match.First();
            var (first, second) = Standings.GamesOf(score.ScoreFormat, score.Sets);
            CountResult(first, second);
            foreach (var player in match)
            {
                var (won, lost) = player.Side == 1 ? (first, second) : (second, first);
                Played(player.PlayerId, player.PlayerName, player.Yours, player.Side == score.Winner ? 1 : -1, won, lost);
            }
        }
    }

    public async Task AddChallengesAsync(IQueryable<Challenge> approved, Guid userId, CancellationToken cancellationToken)
    {
        var challenges = await approved
            .AsNoTracking()
            .Include(c => c.Players).ThenInclude(p => p.Player)
            .Include(c => c.Score)
            .ToListAsync(cancellationToken);
        foreach (var challenge in challenges)
        {
            var score = challenge.Score!;
            var (first, second) = score.GamesOf(challenge.ScoreFormat);
            CountResult(first, second);
            foreach (var player in challenge.Players)
            {
                var (won, lost) = player.Side == 1 ? (first, second) : (second, first);
                var outcome = score.Winner is null ? 0 : score.Winner == player.Side ? 1 : -1;
                Played(player.PlayerId, player.Player.Name, player.Player.UserId == userId, outcome, won, lost);
            }
        }
    }

    public StatsResponse Summary(string name) => new(
        name, results, games,
        [.. players.OrderByDescending(p => p.Value.Wins)
            .ThenByDescending(p => p.Value.GamesFor - p.Value.GamesAgainst)
            .ThenBy(p => p.Value.Name, StringComparer.OrdinalIgnoreCase)
            .ThenBy(p => p.Key).Select(p => p.Value)]);
}
