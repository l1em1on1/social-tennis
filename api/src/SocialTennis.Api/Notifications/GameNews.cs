using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Games;
using SocialTennis.Api.Words;

namespace SocialTennis.Api.Notifications;

internal sealed record GameNews(
    DateOnly? Date,
    TimeOnly? StartTime,
    bool WontBePlayed,
    string ChangedBy,
    IReadOnlyList<IReadOnlyList<string>> Sides,
    int Division,
    int StageNumber,
    string LeagueName,
    string ClubName,
    string TimeZone,
    ScoreFormat ScoreFormat)
{
    public string Match => string.Join(" v ", Sides.Select(side => string.Join(" & ", side)));

    public string Where => $"{LeagueName}, {ClubName}";

    public DateTimeOffset InItsTimeZone(DateTimeOffset moment) => TimeZoneInfo.ConvertTime(moment, TimeZoneInfo.FindSystemTimeZoneById(TimeZone));

    /// <summary>As the app shows a Score (formatSet, web/src/lib/score.ts), the winners' games first.</summary>
    public string Result(ScoreValue score)
    {
        var sets = score.Sets.Select((set, index) =>
        {
            var games = score.Winner == 1 ? $"{set.First}–{set.Second}" : $"{set.Second}–{set.First}";
            return ScoreFormat.IsMatchTiebreak(index) ? $"[{games}]"
                : set is { FirstTiebreak: { } first, SecondTiebreak: { } second } ? $"{games}({Math.Min(first, second)})"
                : games;
        });
        return GameWords.Result(string.Join(" & ", Sides[score.Winner - 1]), sets, score.Retired);
    }

    public static string PathTo(Guid gameId) => $"/games/{gameId}";

    public static IQueryable<Game> PlayedOrStillToPlay(TennisDbContext db) =>
        db.Games.Where(g => g.Score != null || (g.VoidedAt == null && !g.Sides.Any(s => s.Team.WithdrawnAt != null)));

    public static async Task<GameNews?> OfAsync(TennisDbContext db, Guid gameId, Guid? changedById, CancellationToken cancellationToken)
    {
        var standing = PlayedOrStillToPlay(db);
        var game = await db.Games
            .Where(g => g.Id == gameId)
            .Select(g => new
            {
                g.Date,
                g.StartTime,
                WontBePlayed = !standing.Any(s => s.Id == g.Id),
                g.Division,
                StageNumber = g.Stage.Number,
                LeagueName = g.Stage.League.Name,
                ClubName = g.Stage.League.Club.Name,
                g.Stage.League.Club.TimeZone,
                g.Stage.League.ScoreFormat,
                // As the Match screen orders a Side's Teams (GetGame).
                Sides = g.Sides
                    .Select(s => new
                    {
                        s.Side,
                        s.TeamId,
                        Place = db.LadderPlaces.Where(p => p.StageId == g.StageId && p.TeamId == s.TeamId).Select(p => p.Position).FirstOrDefault(),
                    })
                    .OrderBy(s => s.Side)
                    .ThenBy(s => s.Place)
                    .ThenBy(s => s.TeamId)
                    .ToList(),
                ChangedBy = db.Players.Where(p => p.Id == changedById).Select(p => p.Name).FirstOrDefault(),
            })
            .SingleOrDefaultAsync(cancellationToken);
        if (game is null)
        {
            return null;
        }

        // As the Match screen names them. Grouping keeps the read's order, of the Sides and of the Teams on each.
        var lineup = await GameLineups.OfAsync(db, gameId, cancellationToken);
        IReadOnlyList<IReadOnlyList<string>> sides =
        [
            .. game.Sides
                .GroupBy(s => s.Side)
                .Select(side => (IReadOnlyList<string>)
                [
                    .. side.SelectMany(team => lineup.Plays.Where(e => e.TeamId == team.TeamId).Select(e => e.Name)),
                ]),
        ];
        return new GameNews(
            game.Date, game.StartTime, game.WontBePlayed, game.ChangedBy ?? GameWords.SomePlayer, sides, game.Division, game.StageNumber, game.LeagueName,
            game.ClubName, game.TimeZone, game.ScoreFormat);
    }
}
