using System.Globalization;
using System.Text;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Features.Games;

namespace SocialTennis.Api.Notifications;

/// <summary>
/// What a <see cref="GameDateAgreed"/> says, on any channel: when the Game's on, who set it, the
/// match, when and where, the League and Club, a link to the Game, and its calendar file, the same file "Add to
/// calendar" gives on the Game (<see cref="GameCalendarFile"/>).
/// </summary>
/// <remarks>
/// The date, time and Court are the ones raised; the names, League and Club are read as it's sent. Nothing when the
/// Game has gone meanwhile, or its Date has been moved or cleared: that change took back what was told before it, and
/// this would tell it again.
/// </remarks>
public sealed class GameDateAgreedComposer(TennisDbContext db, TimeProvider clock) : NotificationComposer<GameDateAgreed>
{
    public override async Task<NotificationMessage?> ComposeAsync(GameDateAgreed agreed, CancellationToken cancellationToken)
    {
        var game = await db.Games
            .Where(g => g.Id == agreed.GameId && g.Date == agreed.Date && g.StartTime == agreed.StartTime)
            .Select(g => new
            {
                g.Id,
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
                SetBy = db.Players.Where(p => p.Id == agreed.SetById).Select(p => p.Name).FirstOrDefault(),
            })
            .SingleOrDefaultAsync(cancellationToken);
        if (game is null)
        {
            return null;
        }

        // Who plays each Side, Substitutes in the place of those they stand in for, as the Match screen names them.
        // Grouping keeps the read's order, of the Sides and of the Teams on each.
        var lineup = await GameLineups.OfAsync(db, game.Id, cancellationToken);
        IReadOnlyList<IReadOnlyList<string>> sides =
        [
            .. game.Sides
                .GroupBy(s => s.Side)
                .Select(side => (IReadOnlyList<string>)
                [
                    .. side.SelectMany(team => lineup.Plays.Where(e => e.TeamId == team.TeamId).Select(e => e.Name)),
                ]),
        ];
        var calendar = GameCalendarFile.Write(
            new GameCalendarEvent(
                game.Id,
                agreed.Date,
                agreed.StartTime,
                game.TimeZone,
                game.ScoreFormat.SetsPerGame,
                GameCalendarFile.Summary(sides),
                GameCalendarFile.Description(game.LeagueName, game.ClubName, game.Division, game.StageNumber),
                agreed.Court),
            clock.GetUtcNow());

        // "Sat 12 Dec, 18:30 · 6 - astro", as the Game says it once it's agreed.
        var day = agreed.Date.ToString("ddd d MMM", CultureInfo.InvariantCulture);
        var when = agreed.StartTime is { } time ? $"{day}, {time:HH\\:mm}" : day;
        return new NotificationMessage(
            NotificationSubject.Game(game.Id),
            $"Your game's on: {when}",
            "A game date has been agreed",
            [
                $"{game.SetBy ?? "A player"} set the date for your game.",
                $"{string.Join(" & ", sides[0])} v {string.Join(" & ", sides[1])}",
                string.IsNullOrEmpty(agreed.Court) ? when : $"{when} · {agreed.Court}",
                $"{game.LeagueName}, {game.ClubName}",
            ],
            new NotificationLink("See the game", $"/games/{game.Id}"),
            [new NotificationAttachment(GameCalendarFile.FileName(agreed.Date), GameCalendarFile.ContentType, Encoding.UTF8.GetBytes(calendar))]);
    }
}
