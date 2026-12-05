using System.Globalization;
using System.Net;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Email;
using SocialTennis.Api.Features.Games;

namespace SocialTennis.Api.Notifications;

/// <summary>
/// The email for a <see cref="GameDateAgreed"/> (#22 event 4): who set it, the Game, when and where, a link to it,
/// and its calendar file attached, the same file "Add to calendar" gives on the Game (<see cref="GameCalendarFile"/>).
/// Plain text and HTML, as the sign-in email is written, with the privacy notice linked, and where to turn these
/// emails off.
/// </summary>
public static class GameDateAgreedEmail
{
    /// <summary>The email, with no recipient yet: the same for each. None when the Game has gone meanwhile.</summary>
    /// <param name="site">The web app's root, which every link in it is under.</param>
    /// <param name="now">When the calendar file is made.</param>
    public static async Task<OutgoingEmail?> WriteAsync(
        TennisDbContext db, GameDateAgreed agreed, Uri site, DateTimeOffset now, CancellationToken cancellationToken)
    {
        var game = await db.Games
            .Where(g => g.Id == agreed.GameId)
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
                    .ToList(),
                SetBy = db.Players.Where(p => p.Id == agreed.SetById).Select(p => p.Name).FirstOrDefault(),
            })
            .AsSplitQuery()
            .SingleOrDefaultAsync(cancellationToken);
        if (game is null)
        {
            return null;
        }

        // Who plays each Side, Substitutes in the place of those they stand in for (#11), as the Match screen names them.
        var lineup = await GameLineups.OfAsync(db, game.Id, cancellationToken);
        IReadOnlyList<IReadOnlyList<string>> sides =
        [
            .. game.Sides
                .GroupBy(s => s.Side)
                .OrderBy(side => side.Key)
                .Select(side => (IReadOnlyList<string>)
                [
                    .. side.OrderBy(s => s.Place).ThenBy(s => s.TeamId)
                        .SelectMany(team => lineup.Plays.Where(e => e.TeamId == team.TeamId).Select(e => e.Name)),
                ]),
        ];
        var match = $"{string.Join(" & ", sides[0])} v {string.Join(" & ", sides[1])}";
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
            now);

        // "Sat 12 Dec, 18:30 · 6 - astro", as the Game says it once it's agreed.
        var day = agreed.Date.ToString("ddd d MMM", CultureInfo.InvariantCulture);
        var when = agreed.StartTime is { } time ? $"{day}, {time:HH\\:mm}" : day;
        var whenAndWhere = string.IsNullOrEmpty(agreed.Court) ? when : $"{when} · {agreed.Court}";
        var setBy = game.SetBy ?? "A player";
        var where = $"{game.LeagueName}, {game.ClubName}";
        var gameLink = new Uri(site, $"/games/{game.Id}").ToString();
        var profiles = new Uri(site, "/profiles").ToString();
        var privacy = new Uri(site, "/privacy").ToString();
        var html = (string text) => WebUtility.HtmlEncode(text);

        // Each link on a line of its own (docs/tone-of-voice.md): beside other text it breaks in two on a phone.
        var plainText = $"""
            {setBy} set the date for your game:

            {match}
            {whenAndWhere}
            {where}

            To put it in your calendar, open the file attached.

            See the game:
            {gameLink}

            Don't want emails about your games? Turn them off on Profiles:
            {profiles}

            How we use your data:
            {privacy}
            """;

        var htmlBody = $"""
            <!doctype html>
            <html lang="en">
              <body style="font-family: system-ui, -apple-system, 'Segoe UI', sans-serif; line-height: 1.5;">
                <h1 style="font-size: 20px;">Your game's on</h1>
                <p>{html(setBy)} set the date for your game:</p>
                <p>
                  <strong>{html(match)}</strong><br>
                  {html(whenAndWhere)}<br>
                  {html(where)}
                </p>
                <p>To put it in your calendar, open the file attached.</p>
                <p>
                  <a href="{html(gameLink)}" style="display: inline-block; padding: 12px 20px; border-radius: 8px; background: #166534; color: #ffffff; font-weight: 600; text-decoration: none;">See the game</a>
                </p>
                <p style="font-size: 14px; color: #555555;">Don't want emails about your games? <a href="{html(profiles)}">Turn them off on Profiles</a></p>
                <p style="font-size: 14px; color: #555555;"><a href="{html(privacy)}">How we use your data</a></p>
              </body>
            </html>
            """;

        return new OutgoingEmail(
            To: "",
            Subject: $"Your game's on: {when}",
            PlainText: plainText,
            Html: htmlBody,
            Attachments: [new OutgoingAttachment(GameCalendarFile.FileName(agreed.Date), GameCalendarFile.ContentType, System.Text.Encoding.UTF8.GetBytes(calendar))]);
    }
}
