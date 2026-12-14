using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// Its manager adds a guest to a week's list (CONTEXT.md Guest): someone with no account, by name, with a Rating for
/// the draw (1 if none is given), and perhaps a Level, which the draw reads instead once the Club uses the worked-out
/// Rating. In at the end. While the week is open, and on the night too, until it ends. The name is kept with
/// the week for 24 months, then forgotten (<see cref="Jobs.PurgeInactiveAccountsJob"/>, ADR-0024).
/// </summary>
public static class AddGuestToSocialList
{
    public static async Task<Results<Created<AddGuestToSocialListResponse>, NotFound, ProblemHttpResult>> HandleAsync(
        Guid socialId,
        DateOnly date,
        AddGuestToSocialListRequest request,
        TennisDbContext db,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        await using var transaction = await SocialSchedule.LockAsync(db, socialId, cancellationToken);
        var schedule = await SocialSchedule.LoadAsync(db, socialId, cancellationToken);
        var now = clock.GetUtcNow();
        if (schedule?.Weeks.Week(date, now) is not { } week)
        {
            return TypedResults.NotFound();
        }

        if (schedule.ListClosed(week) is { } closed)
        {
            return closed;
        }

        schedule.KeepOpen(db, now);
        await SocialSchedule.RowAsync(db, socialId, date, cancellationToken);
        var guest = new SocialReply
        {
            Id = Guid.NewGuid(),
            SocialId = socialId,
            Date = date,
            GuestName = request.Name.Trim(),
            GuestRating = request.Rating ?? Player.DefaultRating,
            GuestLevel = request.Level,
            Answer = SocialAnswer.In,
            Position = await SocialList.NextPositionAsync(db, socialId, date, cancellationToken),
            RepliedAt = now,
        };
        db.SocialReplies.Add(guest);
        await db.SaveChangesAsync(cancellationToken);
        await SocialDrawing.FollowAsync(db, socialId, date, cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return TypedResults.Created((string?)null, new AddGuestToSocialListResponse(guest.Id));
    }
}
