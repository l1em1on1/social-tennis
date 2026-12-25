using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// A week's list: the replies and guests on it, in order, and the places cut from its top. What
/// reads it and what changes it share this.
/// </summary>
internal static class SocialList
{
    /// <summary>
    /// A name on a week as it's stored, with its Player's name, membership of the Social's Club and gender: a guest has
    /// no Player, and none of those, but perhaps a Level of their own.
    /// </summary>
    /// <param name="InClub">None for a Player who has left the Club since, whose reply stays.</param>
    /// <param name="UsesWorkedOutRating">Whether the Social's Club uses the worked-out Rating (<see cref="Club.UsesWorkedOutRating"/>).</param>
    /// <param name="InSocial">Their rating in the Social itself: none for a guest, with no game there yet, or while it keeps no scores.</param>
    /// <param name="DrawsUseSocialRating">Whether the Social's draws go by its own rating (<see cref="Social.DrawsUseSocialRating"/>).</param>
    /// <param name="Held">Whether a User holds the Player: a Former player is held by nobody, and deleting the account cleared their gender.</param>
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
        /// <summary>Their Level, for the draw and those who run it: a Player's in the Club, or the one given a guest on the week.</summary>
        public int? Level => InClub?.Level ?? GuestLevel;

        /// <summary>
        /// Their Rating, for the draw and those who run it: theirs in the Social itself, if its draws use that and it's
        /// from enough games, or else by the Club's switch (<see cref="ClubRatings.InUse"/>). One who has left the Club
        /// since has no Level there, so reads as anyone new does.
        /// </summary>
        public int Rating => DrawsUseSocialRating && InSocial is { } own && own.Games >= SocialRating.MinGamesToDraw
            ? own.Rating
            : ClubRatings.InUse(UsesWorkedOutRating, InClub?.WorkedOutRating, Level);
    }

    /// <summary>A Player's Level in the Social's Club, and their Rating there worked out from results.</summary>
    internal sealed record InClub(int? Level, int? WorkedOutRating);

    /// <summary>A Player's rating in one Social (<see cref="SocialRating"/>), and how many games it's from.</summary>
    internal sealed record InSocial(int Rating, int Games);

    /// <summary>
    /// The names on these Socials' weeks on these dates, those Out left off, by week: each week's in the list's order.
    /// One command, however many weeks.
    /// </summary>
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

    /// <summary>These names, by id, in one command: none for one that's gone.</summary>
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
                .Select(m => new InClub(m.Level, m.WorkedOutRating))
                .FirstOrDefault(),
            r.Session.Social.Club.UsesWorkedOutRating,
            db.SocialRatings
                .Where(s => s.SocialId == r.SocialId && s.PlayerId == r.PlayerId && s.Social.KeepScores)
                .Select(s => new InSocial(s.Rating, s.Games))
                .FirstOrDefault(),
            r.Session.Social.DrawsUseSocialRating,
            r.Player.Gender,
            r.Player.UserId != null));

    /// <summary>
    /// The week's list as the caller sees it, from its names (<see cref="ReadAsync"/>): by name, guests included, and
    /// with each name's rating in this Social, and its Level, gender and Rating for those who run the Social
    /// (<paramref name="details"/>). The places
    /// follow the courts the week plays on and its singles as they are now.
    /// </summary>
    public static SocialSessionList View(IReadOnlyList<Name> names, Social social, SocialWeek week, bool details)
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
                name.InSocial?.Rating,
                details
                    ? new SocialListDetails(
                        name.Level,
                        name.Gender,
                        name.Rating,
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

    /// <summary>The week's Ins, in the list's order, tracked to change.</summary>
    public static Task<List<SocialReply>> InsAsync(TennisDbContext db, Guid socialId, DateOnly date, CancellationToken cancellationToken) =>
        db.SocialReplies
            .Where(r => r.SocialId == socialId && r.Date == date && r.Answer == SocialAnswer.In)
            .OrderBy(r => r.Position)
            .ThenBy(r => r.RepliedAt)
            .ThenBy(r => r.Id)
            .ToListAsync(cancellationToken);

    /// <summary>
    /// Puts the week's Ins in the order given: they take the positions they held between them, so the Maybes keep theirs
    /// and a new reply still goes to the end.
    /// </summary>
    public static void Order(IReadOnlyList<SocialReply> ins)
    {
        foreach (var (reply, position) in ins.Zip(ins.Select(r => r.Position).Order().ToList()))
        {
            reply.Position = position;
        }
    }

    /// <summary>The position after every name on the week: a new answer, or a name added, goes to the end.</summary>
    public static async Task<int> NextPositionAsync(TennisDbContext db, Guid socialId, DateOnly date, CancellationToken cancellationToken) =>
        (await db.SocialReplies.Where(r => r.SocialId == socialId && r.Date == date).MaxAsync(r => (int?)r.Position, cancellationToken) ?? 0) + 1;

    /// <summary>A Player's reply on the week, tracked to change; none if they have none.</summary>
    public static Task<SocialReply?> ReplyOfAsync(
        TennisDbContext db, Guid socialId, DateOnly date, Guid playerId, CancellationToken cancellationToken) =>
        db.SocialReplies.SingleOrDefaultAsync(r => r.SocialId == socialId && r.Date == date && r.PlayerId == playerId, cancellationToken);

    /// <summary>
    /// Sets a Player's answer, on their reply or a new one. A new answer goes to the end of the order; the same one
    /// keeps its place.
    /// </summary>
    /// <returns>Their reply, tracked.</returns>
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
                .ExecuteDeleteAsync(cancellationToken);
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

    /// <summary>A limit's refusal of a Player's own In or Maybe, or the invitations', saying who the Social is for.</summary>
    public static ProblemHttpResult KeptOut(SocialLimit limit, Social social)
    {
        var levels = $"It's for levels {social.MinLevel} to {social.MaxLevel}.";
        var (code, title, detail) = limit switch
        {
            SocialLimit.Levels => (RefusalCode.OutsideLevels, "This social is for other levels.", levels),
            SocialLimit.NoLevel => (RefusalCode.NoLevel, "This player needs a level for this social.", $"{levels} A club manager sets levels."),
            SocialLimit.NotInvited => (RefusalCode.NotInvited, "This social is by invitation, and this player isn't invited.", "Its managers send the invitations."),
            _ => (
                RefusalCode.OtherGender,
                "This social isn't for this player's gender.",
                social.Gender == PlayerGender.Female ? "It's for women." : "It's for men."),
        };
        return Refusals.Conflict(code, title, detail);
    }
}
