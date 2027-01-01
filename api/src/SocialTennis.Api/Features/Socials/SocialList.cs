using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;
using SocialTennis.Api.Membership;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Socials;

internal static class SocialList
{
    /// <summary>
    /// InClub is null for a guest, and for a Player who has left the Club since, whose reply stays. Held is false for a
    /// Former player.
    /// </summary>
    internal sealed record Name(
        Guid Id,
        Guid SocialId,
        DateOnly Date,
        Guid? PlayerId,
        SocialAnswer Answer,
        bool HappyToPlaySingles,
        string? GuestName,
        int? GuestLevel,
        string? PlayerName,
        InClub? InClub,
        bool UsesWorkedOutRating,
        InSocial? InSocial,
        bool DrawsUseSocialRating,
        PlayerGender? Gender,
        bool Held)
    {
        public int? Level => InClub?.Level ?? GuestLevel;

        /// <summary>One who has left the Club since has no Level there, so reads as anyone new does.</summary>
        public int Rating => OwnInUse?.Rating ?? ClubRatings.InUse(UsesWorkedOutRating, InClub?.DoublesRating, Level);

        public int? RatingResults => OwnInUse?.Games
            ?? (UsesWorkedOutRating && InClub?.DoublesRating is not null ? InClub.DoublesResults : null);

        private InSocial? OwnInUse => DrawsUseSocialRating && InSocial?.Games >= SocialRating.MinGamesToDraw ? InSocial : null;
    }

    internal sealed record InClub(int? Level, int? DoublesRating, int? DoublesResults);

    internal sealed record InSocial(int Rating, int Games);

    /// <summary>Those Out are left off. One command, however many weeks.</summary>
    public static async Task<ILookup<(Guid SocialId, DateOnly Date), Name>> ReadAsync(
        TennisDbContext db, IReadOnlyCollection<Guid> socialIds, IReadOnlyCollection<DateOnly> dates, CancellationToken cancellationToken) =>
        (await Names(
                db,
                db.SocialReplies
                    .Where(r => socialIds.Contains(r.SocialId) && dates.Contains(r.Date) && r.Answer != SocialAnswer.Out)
                    .OrderBy(r => r.Position)
                    .ThenBy(r => r.RepliedAt)
                    .ThenBy(r => r.Id))
            .ToListAsync(cancellationToken))
        .ToLookup(n => (n.SocialId, n.Date));

    public static Task<Dictionary<Guid, Name>> ByIdAsync(TennisDbContext db, IReadOnlyCollection<Guid> ids, CancellationToken cancellationToken) =>
        Names(db, db.SocialReplies.Where(r => ids.Contains(r.Id))).ToDictionaryAsync(n => n.Id, cancellationToken);

    private static IQueryable<Name> Names(TennisDbContext db, IQueryable<SocialReply> replies) =>
        replies.Select(r => new Name(
            r.Id,
            r.SocialId,
            r.Date,
            r.PlayerId,
            r.Answer,
            r.HappyToPlaySingles,
            r.GuestName,
            r.GuestLevel,
            r.Player!.Name,
            db.ClubMemberships
                .Where(m => m.PlayerId == r.PlayerId && db.Socials.Any(s => s.Id == r.SocialId && s.ClubId == m.ClubId))
                .Select(m => new InClub(m.Level, m.DoublesRating, m.DoublesResults))
                .FirstOrDefault(),
            r.Session.Social.Club.UsesWorkedOutRating,
            db.SocialRatings
                .Where(s => s.SocialId == r.SocialId && s.PlayerId == r.PlayerId && s.Social.KeepScores)
                .Select(s => new InSocial(s.Rating, s.Games))
                .FirstOrDefault(),
            r.Session.Social.DrawsUseSocialRating,
            r.Player.Gender,
            r.Player.UserId != null));

    public static SocialSessionList View(IReadOnlyList<Name> names, Social social, SocialWeek week, bool runs)
    {
        SocialListEntry Entry(Name name)
        {
            var guest = name.PlayerId is null;
            return new SocialListEntry(
                name.Id,
                name.PlayerId,
                guest ? name.GuestName ?? SocialReply.ForgottenGuestName : name.PlayerName!,
                guest,
                name.HappyToPlaySingles,
                runs || social.ShowRatingsToMembers ? name.InSocial?.Rating : null,
                runs
                    ? new SocialListDetails(
                        name.Level,
                        name.Gender,
                        name.Rating,
                        name.RatingResults,
                        name.InSocial?.Games ?? 0,
                        name.Held && name.Gender is null && social.Gender is not null)
                    : null);
        }

        var ins = names.Where(n => n.Answer == SocialAnswer.In).ToList();
        var places = SocialPlaces.Of(week.Settings.Singles, week.Courts.Count, [.. ins.Select(n => n.HappyToPlaySingles)]);
        return new SocialSessionList(
            [.. ins.Take(places.Playing).Select(Entry)],
            [.. ins.Skip(places.Playing).Select(Entry)],
            [.. names.Where(n => n.Answer == SocialAnswer.Maybe).Select(Entry)],
            places.DoublesCourts,
            places.SinglesCourts);
    }

    public static Task<List<SocialReply>> InsAsync(TennisDbContext db, Guid socialId, DateOnly date, CancellationToken cancellationToken) =>
        db.SocialReplies
            .Where(r => r.SocialId == socialId && r.Date == date && r.Answer == SocialAnswer.In)
            .OrderBy(r => r.Position)
            .ThenBy(r => r.RepliedAt)
            .ThenBy(r => r.Id)
            .ToListAsync(cancellationToken);

    /// <summary>
    /// They take the positions they held between them, so the Maybes keep theirs and a new reply still goes to the end.
    /// </summary>
    public static void Order(IReadOnlyList<SocialReply> ins)
    {
        foreach (var (reply, position) in ins.Zip(ins.Select(r => r.Position).Order().ToList()))
        {
            reply.Position = position;
        }
    }

    public static async Task<int> NextPositionAsync(TennisDbContext db, Guid socialId, DateOnly date, CancellationToken cancellationToken) =>
        (await db.SocialReplies.Where(r => r.SocialId == socialId && r.Date == date).MaxAsync(r => (int?)r.Position, cancellationToken) ?? 0) + 1;

    public static Task<SocialReply?> ReplyOfAsync(
        TennisDbContext db, Guid socialId, DateOnly date, Guid playerId, CancellationToken cancellationToken) =>
        db.SocialReplies.SingleOrDefaultAsync(r => r.SocialId == socialId && r.Date == date && r.PlayerId == playerId, cancellationToken);

    /// <summary>A new answer goes to the end of the order; the same one keeps its place.</summary>
    public static async Task<SocialReply> AnswerAsync(
        TennisDbContext db, Guid socialId, DateOnly date, Guid playerId, SocialReply? reply, SocialAnswer answer, DateTimeOffset now,
        CancellationToken cancellationToken)
    {
        if (reply is null)
        {
            reply = new SocialReply { Id = Guid.NewGuid(), SocialId = socialId, Date = date, PlayerId = playerId };
            db.SocialReplies.Add(reply);
            // On the list again, so the news that they were taken off it is over, whatever they answer later.
            await db.UserNotifications
                .Where(n => n.SocialId == socialId && n.WeekDate == date && n.TakenOffPlayerId == playerId)
                .TakeBackAsync(cancellationToken);
        }
        else if (reply.Answer == answer)
        {
            return reply;
        }

        reply.Answer = answer;
        reply.Position = await NextPositionAsync(db, socialId, date, cancellationToken);
        reply.RepliedAt = now;
        return reply;
    }

    public static ProblemHttpResult KeptOut(SocialLimit limit, Social social)
    {
        var (code, title) = limit switch
        {
            SocialLimit.Levels => (RefusalCode.OutsideLevels, $"The Social is for Levels {social.MinLevel} to {social.MaxLevel}."),
            SocialLimit.NoLevel => (RefusalCode.NoLevel, $"The Player has no Level, and the Social is for Levels {social.MinLevel} to {social.MaxLevel}."),
            SocialLimit.NotInvited => (RefusalCode.NotInvited, "The Social is by invitation, and the Player isn't invited."),
            _ => (RefusalCode.OtherGender, $"The Social is for {social.Gender} Players."),
        };
        return Refusals.Conflict(code, title);
    }
}
