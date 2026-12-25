using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// One week of a Social as the signed-in User sees it: its settings, its note and where it is, its list, its draw,
/// and the caller's Players' replies and rounds. The week's page reads it, and the Socials tab each running Social's
/// next.
/// </summary>
/// <remarks>
/// Whoever sees the Social sees the list by name, guests included, with each Player's rating in the Social; those who run it see each name's Level, gender and
/// Rating too, and whose gender isn't set where the Social is for one gender, never an email (ADR-0024). Each of the
/// caller's Players in the Club comes with their reply and the limit, if any, that keeps them from replying In or Maybe.
/// Whoever sees the week sees its draw by name too, with each game's score where the week keeps them, and each
/// of the caller's Players their rounds in it. Each game says whether the caller may enter its score.
/// </remarks>
internal static class SocialWeekView
{
    /// <summary>
    /// What the weeks are composed from: the caller's Players in their Clubs, with their replies, which of them are
    /// invited to the invitation-only Socials among the weeks', and each week's names and draw.
    /// </summary>
    internal sealed record Stored(
        IReadOnlyList<YourPlayer> Yours,
        IReadOnlySet<(Guid SocialId, Guid PlayerId)> Invited,
        ILookup<(Guid SocialId, DateOnly Date), SocialList.Name> Names,
        IReadOnlyDictionary<(Guid SocialId, DateOnly Date), SocialDrawing.Stored> Draws);

    /// <summary>One of the caller's Players, a member of a Club, with their Level there and their replies to the weeks.</summary>
    internal sealed record YourPlayer(
        Guid ClubId, Guid PlayerId, string Name, int? Level, PlayerGender? Gender, IReadOnlyList<YourReply> Replies);

    /// <summary>A reply of one of the caller's Players to a week: theirs, Out too, which the list leaves off.</summary>
    internal sealed record YourReply(Guid SocialId, DateOnly Date, SocialAnswer Answer, bool HappyToPlaySingles);

    /// <summary>
    /// Everything these weeks are composed from, for the signed-in User, in as many commands for one week as for
    /// many: the Socials tab reads every running Social's next week at once. Nothing for no weeks.
    /// </summary>
    /// <remarks>
    /// <c>Contains</c> translates over a list of values, not of pairs (EF Core docs, "Queries with primitive
    /// collections"), so each read asks for these Socials' weeks on these dates: one Social's week on another's date
    /// comes too, and is left unused. A collection in a projection is part of its query's one command (EF Core docs,
    /// "Single vs. split queries"), so the replies come with the Players. Their invitations are a command of their own,
    /// only when a Social among the weeks is invitation only: a second collection beside the replies would split it
    /// into more.
    /// </remarks>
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

    /// <summary>One week, from what <see cref="ReadAsync"/> read for it.</summary>
    /// <param name="courts">The Social's Club's courts by id, with their closures.</param>
    /// <param name="runs">Whether the caller runs the Social.</param>
    /// <param name="clashes">The courts the Club's other Socials have then, for the week's own read to those who run it.</param>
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
