using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// A week's list (#15, ADR-0038): the replies and guests on it, in order, and the places cut from its top. What
/// reads it and what changes it share this.
/// </summary>
internal static class SocialList
{
    /// <summary>
    /// The week's list as the caller sees it: by name, guests included, and with each name's Level, gender and Rating
    /// for those who run the Social (<paramref name="details"/>). The places follow the courts the week plays on and its
    /// singles as they are now.
    /// </summary>
    public static async Task<SocialSessionList> ReadAsync(
        TennisDbContext db, Social social, SocialWeek week, bool details, CancellationToken cancellationToken)
    {
        var names = await db.SocialReplies
            .Where(r => r.SocialId == social.Id && r.Date == week.Date && r.Answer != SocialAnswer.Out)
            .OrderBy(r => r.Position)
            .ThenBy(r => r.RepliedAt)
            .ThenBy(r => r.Id)
            .Select(r => new
            {
                r.Id,
                r.PlayerId,
                r.Answer,
                r.HappyToPlaySingles,
                r.GuestName,
                r.GuestRating,
                // A guest has no Player: these are null for one.
                PlayerName = r.Player!.Name,
                // The Level in the Social's Club (#340): none for a Player who has left it since, whose reply stays.
                Level = db.ClubMemberships
                    .Where(m => m.PlayerId == r.PlayerId && m.ClubId == social.ClubId)
                    .Select(m => m.Level)
                    .FirstOrDefault(),
                r.Player.Gender,
                Rating = (int?)r.Player.Rating,
                // A Former player is held by nobody (#116): deleting the account cleared their gender.
                Held = r.Player.UserId != null,
            })
            .ToListAsync(cancellationToken);

        SocialListEntry Entry(int index)
        {
            var name = names[index];
            var guest = name.PlayerId is null;
            return new SocialListEntry(
                name.Id,
                name.PlayerId,
                guest ? name.GuestName ?? SocialReply.ForgottenGuestName : name.PlayerName!,
                guest,
                name.HappyToPlaySingles,
                details
                    ? new SocialListDetails(
                        name.Level,
                        name.Gender,
                        name.Rating ?? name.GuestRating ?? Player.DefaultRating,
                        name.Held && name.Gender is null && social.Gender is not null)
                    : null);
        }

        var ins = Enumerable.Range(0, names.Count).Where(i => names[i].Answer == SocialAnswer.In).ToList();
        var places = SocialPlaces.Of(week.Settings.Singles, week.Courts.Count, [.. ins.Select(i => names[i].HappyToPlaySingles)]);
        return new SocialSessionList(
            [.. ins.Take(places.Playing).Select(Entry)],
            [.. ins.Skip(places.Playing).Select(Entry)],
            [.. Enumerable.Range(0, names.Count).Where(i => names[i].Answer == SocialAnswer.Maybe).Select(Entry)],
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
        var (type, title, detail) = limit switch
        {
            SocialLimit.Levels => ("outside-levels", "This social is for other levels.", levels),
            SocialLimit.NoLevel => ("no-level", "This player needs a level for this social.", $"{levels} A club manager sets levels."),
            _ => (
                "other-gender",
                "This social isn't for this player's gender.",
                social.Gender == PlayerGender.Female ? "It's for women." : "It's for men."),
        };
        return TypedResults.Problem(statusCode: StatusCodes.Status409Conflict, type: type, title: title, detail: detail);
    }
}
