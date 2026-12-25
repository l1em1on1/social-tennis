using System.Globalization;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Games;

namespace SocialTennis.Api.Notifications;

/// <summary>What every notification about a Game says alike, its Date's, its Score's and its Substitutes', read as it's sent.</summary>
/// <param name="Date">The Date agreed now, if any.</param>
/// <param name="StartTime">When it starts that day, if that's agreed.</param>
/// <param name="WontBePlayed">It has no Score and won't get one: marked not played, or a Side has withdrawn.</param>
/// <param name="ChangedBy">The Player who changed the Date, or entered or changed the Score, by name, for news of that.</param>
/// <param name="Sides">Who plays each Side, by name, as the Match screen names them.</param>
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
    /// <summary>"Ann &amp; Bob v Cat &amp; Dan".</summary>
    public string Match => string.Join(" v ", Sides.Select(side => string.Join(" & ", side)));

    /// <summary>"Summer Ladder, Riverside".</summary>
    public string Where => $"{LeagueName}, {ClubName}";

    /// <summary>"Sat 12 Dec, 18:30", as the Game says it once it's agreed.</summary>
    public static string When(DateOnly date, TimeOnly? startTime)
    {
        var day = date.ToString("ddd d MMM", CultureInfo.InvariantCulture);
        return startTime is { } time ? $"{day}, {time:HH\\:mm}" : day;
    }

    /// <summary>"18:30–20:30".</summary>
    public static string Times(TimeOnly startTime, TimeOnly endTime) => $"{startTime:HH\\:mm}–{endTime:HH\\:mm}";

    public static NotificationLink LinkTo(Guid gameId) => new("See the game", $"/games/{gameId}");

    /// <summary>
    /// The Games whose news holds: played, or still to be. Not one marked not played, nor one a Side has withdrawn from.
    /// </summary>
    public static IQueryable<Game> Standing(TennisDbContext db) =>
        db.Games.Where(g => g.Score != null || (g.VoidedAt == null && !g.Sides.Any(s => s.Team.WithdrawnAt != null)));

    /// <summary>The Game as it stands; none when it has gone.</summary>
    public static async Task<GameNews?> OfAsync(TennisDbContext db, Guid gameId, Guid? changedById, CancellationToken cancellationToken)
    {
        var standing = Standing(db);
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
                // As the Match screen orders a Side's Teams (GetGame): by ladder place, then Team.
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

        // Who plays each Side, Substitutes in the place of those they stand in for, as the Match screen names them.
        // Grouping keeps the read's order, of the Sides and of the Teams on each.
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
            game.Date, game.StartTime, game.WontBePlayed, game.ChangedBy ?? "A player", sides, game.Division, game.StageNumber, game.LeagueName,
            game.ClubName, game.TimeZone, game.ScoreFormat);
    }
}
