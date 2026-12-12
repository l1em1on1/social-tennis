using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// One week of a Social as the signed-in User sees it: its settings, its note and where it is, its list, its draw,
/// and the caller's Players' replies and rounds. The week's page reads it, and the Socials tab each running Social's
/// next.
/// </summary>
/// <remarks>
/// Whoever sees the Social sees the list by name, guests included; those who run it see each name's Level, gender and
/// Rating too, and whose gender isn't set where the Social is for one gender, never an email (ADR-0024). Each of the
/// caller's Players in the Club comes with their reply and the limit, if any, that keeps them from replying In or Maybe.
/// Whoever sees the week sees its draw by name too, with each game's score where the week keeps them, and each
/// of the caller's Players their rounds in it. Each game says whether the caller may enter its score.
/// </remarks>
internal static class SocialWeekView
{
    /// <param name="courts">The Social's Club's courts by id.</param>
    public static async Task<GetSocialSessionResponse> ReadAsync(
        TennisDbContext db,
        ManagerAccess access,
        ClaimsPrincipal user,
        Social social,
        IReadOnlyDictionary<Guid, Court> courts,
        SocialWeek week,
        CancellationToken cancellationToken)
    {
        var settings = week.Settings;
        var runs = await access.RunsSocialAsync(user, social.Id, cancellationToken);
        var userId = user.UserId();
        var yours = await db.ClubMemberships
            .Where(m => m.ClubId == social.ClubId && m.Status == ClubMembershipStatus.Active && m.Player.UserId == userId)
            .OrderBy(m => m.Player.CreatedAt)
            .ThenBy(m => m.PlayerId)
            .Select(m => new
            {
                m.PlayerId,
                m.Player.Name,
                // The Level in the Social's Club.
                m.Level,
                m.Player.Gender,
                Reply = db.SocialReplies
                    .Where(r => r.SocialId == social.Id && r.Date == week.Date && r.PlayerId == m.PlayerId)
                    .Select(r => new { r.Answer, r.HappyToPlaySingles })
                    .FirstOrDefault(),
            })
            .ToListAsync(cancellationToken);
        var list = await SocialList.ReadAsync(db, social, week, runs, cancellationToken);
        var caller = new SocialDrawing.Caller(runs, yours.Select(p => p.PlayerId).ToHashSet());
        var draw = await SocialDrawing.ReadAsync(db, social.Id, week.Date, cancellationToken) is { } stored
            ? SocialDrawing.View(stored, week, courts, list, caller)
            : null;

        return new GetSocialSessionResponse(
            social.Id,
            social.Name,
            social.ClubId,
            week.Date,
            settings.StartTime,
            settings.EndTime,
            SocialCourt.OfWeek(week, courts),
            settings.Format,
            settings.RiverStart,
            settings.Singles,
            week.RoundMinutes,
            week.KeepScores,
            week.Note,
            week.Status,
            week.Changed,
            runs,
            list,
            draw,
            [.. yours.Select(p => new SocialSessionPlayer(
                p.PlayerId,
                p.Name,
                p.Reply?.Answer,
                p.Reply?.HappyToPlaySingles ?? false,
                social.KeepsOut(p.Level, p.Gender),
                SocialDrawing.RoundsOf(draw, p.PlayerId)))]);
    }
}
