using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// Whoever sees the Social sees the list and the draw by name. Those who run it see each name's Level, gender and
/// Rating too, never an email, and say whether members see the Social's own ratings (ADR-0024).
/// </summary>
internal static class SocialWeekView
{
    internal sealed record Stored(
        IReadOnlyList<YourPlayer> Yours,
        IReadOnlySet<(Guid SocialId, Guid PlayerId)> Invited,
        ILookup<(Guid SocialId, DateOnly Date), SocialList.Name> Names,
        IReadOnlyDictionary<(Guid SocialId, DateOnly Date), SocialDrawing.Stored> Draws);

    internal sealed record YourPlayer(
        Guid ClubId, Guid PlayerId, string Name, int? Level, PlayerGender? Gender, IReadOnlyList<YourReply> Replies);

    internal sealed record YourReply(Guid SocialId, DateOnly Date, SocialAnswer Answer, bool HappyToPlaySingles);

    /// <summary>
    /// As many commands for one week as for many. Contains translates over a list of values, not of pairs (EF Core
    /// docs, "Queries with primitive collections"), so one Social's week on another's date comes too, and is left
    /// unused. The invitations are a command of their own: a second collection beside the replies would split the query
    /// into more (EF Core docs, "Single vs. split queries").
    /// </summary>
    public static async Task<Stored> ReadAsync(
        TennisDbContext db,
        ClaimsPrincipal user,
        IReadOnlyCollection<(Social Social, SocialWeek Week)> weeks,
        CancellationToken cancellationToken)
    {
        if (weeks.Count == 0)
        {
            return new Stored(
                [],
                new HashSet<(Guid, Guid)>(),
                Array.Empty<SocialList.Name>().ToLookup(n => (n.SocialId, n.Date)),
                new Dictionary<(Guid, DateOnly), SocialDrawing.Stored>());
        }

        List<Guid> clubIds = [.. weeks.Select(w => w.Social.ClubId).Distinct()];
        List<Guid> socialIds = [.. weeks.Select(w => w.Social.Id).Distinct()];
        List<DateOnly> dates = [.. weeks.Select(w => w.Week.Date).Distinct()];
        var userId = user.UserId();
        var yours = await ClubMembers.Active(db)
            .Where(m => clubIds.Contains(m.ClubId) && m.Player.UserId == userId)
            .OrderBy(m => m.Player.CreatedAt)
            .ThenBy(m => m.PlayerId)
            .Select(m => new YourPlayer(
                m.ClubId,
                m.PlayerId,
                m.Player.Name,
                m.Level,
                m.Player.Gender,
                db.SocialReplies
                    .Where(r => r.PlayerId == m.PlayerId && socialIds.Contains(r.SocialId) && dates.Contains(r.Date))
                    .Select(r => new YourReply(r.SocialId, r.Date, r.Answer, r.HappyToPlaySingles))
                    .ToList()))
            .ToListAsync(cancellationToken);
        List<Guid> invitationOnly = [.. weeks.Where(w => w.Social.InvitationOnly).Select(w => w.Social.Id).Distinct()];
        var invited = invitationOnly.Count == 0
            ? []
            : await db.SocialInvitations
                .Where(i => invitationOnly.Contains(i.SocialId) && i.Player.UserId == userId)
                .Select(i => new { i.SocialId, i.PlayerId })
                .ToListAsync(cancellationToken);
        return new Stored(
            yours,
            invited.Select(i => (i.SocialId, i.PlayerId)).ToHashSet(),
            await SocialList.ReadAsync(db, socialIds, dates, cancellationToken),
            await SocialDrawing.ReadAsync(db, socialIds, dates, cancellationToken));
    }

    public static GetSocialSessionResponse View(
        Stored stored,
        Social social,
        IReadOnlyDictionary<Guid, Court> courts,
        SocialWeek week,
        bool runs,
        IReadOnlyList<SocialCourtClash> clashes)
    {
        var settings = week.Settings;
        var key = (social.Id, week.Date);
        var yours = stored.Yours.Where(p => p.ClubId == social.ClubId).ToList();
        var list = SocialList.View([.. stored.Names[key]], social, week, runs);
        var caller = new SocialDrawing.Caller(runs, yours.Select(p => p.PlayerId).ToHashSet());
        var draw = stored.Draws.TryGetValue(key, out var made) ? SocialDrawing.View(made, week, courts, list, caller) : null;

        SocialSessionPlayer Yours(YourPlayer player)
        {
            var reply = player.Replies.FirstOrDefault(r => (r.SocialId, r.Date) == key);
            return new SocialSessionPlayer(
                player.PlayerId,
                player.Name,
                reply?.Answer,
                reply?.HappyToPlaySingles ?? false,
                social.KeepsOut(player.Level, player.Gender, stored.Invited.Contains((social.Id, player.PlayerId))),
                SocialDrawing.RoundsOf(draw, player.PlayerId));
        }

        return new GetSocialSessionResponse(
            social.Id,
            social.Name,
            social.ClubId,
            week.Date,
            settings.StartTime,
            settings.EndTime,
            SocialCourt.OfWeek(week, courts, runs),
            clashes,
            settings.Format,
            settings.RiverStart,
            settings.Singles,
            week.RoundMinutes,
            week.KeepScores,
            week.Note,
            week.Status,
            week.Changed,
            runs,
            runs && week.CalledLately,
            list,
            draw,
            [.. yours.Select(Yours)]);
    }
}
