using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// A week's list (ADR-0038): the replies and guests on it, in order, and the places cut from its top. What
/// reads it and what changes it share this.
/// </summary>
internal static class SocialList
{
    /// <summary>
    /// A name on a week as it's stored, with its Player's name, membership of the Social's Club and gender: a guest has
    /// no Player, and none of those.
    /// </summary>
    /// <param name="InClub">None for a Player who has left the Club since, whose reply stays.</param>
    /// <param name="Held">Whether a User holds the Player: a Former player is held by nobody, and deleting the account cleared their gender.</param>
    internal sealed record Name(
        Guid Id,
        Guid SocialId,
        DateOnly Date,
        Guid? PlayerId,
        SocialAnswer Answer,
        bool HappyToPlaySingles,
        string? GuestName,
        int? GuestRating,
        string? PlayerName,
        InClub? InClub,
        PlayerGender? Gender,
        bool Held);

    /// <summary>A Player's Level and Rating in the Social's Club.</summary>
    internal sealed record InClub(int? Level, int Rating);

    /// <summary>
    /// The names on these Socials' weeks on these dates, those Out left off, by week: each week's in the list's order.
    /// One command, however many weeks.
    /// </summary>
    public static async Task<ILookup<(Guid SocialId, DateOnly Date), Name>> ReadAsync(
        TennisDbContext db, IReadOnlyCollection<Guid> socialIds, IReadOnlyCollection<DateOnly> dates, CancellationToken cancellationToken) =>
        (await db.SocialReplies
            .Where(r => socialIds.Contains(r.SocialId) && dates.Contains(r.Date) && r.Answer != SocialAnswer.Out)
            .OrderBy(r => r.Position)
            .ThenBy(r => r.RepliedAt)
            .ThenBy(r => r.Id)
            .Select(r => new Name(
                r.Id,
                r.SocialId,
                r.Date,
                r.PlayerId,
                r.Answer,
                r.HappyToPlaySingles,
                r.GuestName,
                r.GuestRating,
                r.Player!.Name,
                db.ClubMemberships
                    .Where(m => m.PlayerId == r.PlayerId && db.Socials.Any(s => s.Id == r.SocialId && s.ClubId == m.ClubId))
                    .Select(m => new InClub(m.Level, m.Rating))
                    .FirstOrDefault(),
                r.Player.Gender,
                r.Player.UserId != null))
            .ToListAsync(cancellationToken))
        .ToLookup(n => (n.SocialId, n.Date));

    /// <summary>
    /// The week's list as the caller sees it, from its names (<see cref="ReadAsync"/>): by name, guests included, and
    /// with each name's Level, gender and Rating for those who run the Social (<paramref name="details"/>). The places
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
                details
                    ? new SocialListDetails(
                        name.InClub?.Level,
                        name.Gender,
                        // One who has left the Club since reads as anyone new does.
                        name.InClub?.Rating ?? name.GuestRating ?? Player.DefaultRating,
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

    /// <summary>A limit's refusal of a Player's own In or Maybe, saying who the Social is for.</summary>
    public static ProblemHttpResult KeptOut(SocialLimit limit, Social social)
    {
        var levels = $"It's for levels {social.MinLevel} to {social.MaxLevel}.";
        var (code, title, detail) = limit switch
        {
            SocialLimit.Levels => (RefusalCode.OutsideLevels, "This social is for other levels.", levels),
            SocialLimit.NoLevel => (RefusalCode.NoLevel, "This player needs a level for this social.", $"{levels} A club manager sets levels."),
            _ => (
                RefusalCode.OtherGender,
                "This social isn't for this player's gender.",
                social.Gender == PlayerGender.Female ? "It's for women." : "It's for men."),
        };
        return Refusals.Conflict(code, title, detail);
    }
}
