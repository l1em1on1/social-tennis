using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;

namespace SocialTennis.Api.Features.Socials;

/// <summary>Those a week's list leaves out, which only whoever runs the Social may see (ADR-0024).</summary>
public static class GetSocialOtherReplies
{
    public static async Task<Results<Ok<GetSocialOtherRepliesResponse>, NotFound>> HandleAsync(
        Guid socialId, DateOnly date, TennisDbContext db, TimeProvider clock, CancellationToken cancellationToken)
    {
        var now = clock.GetUtcNow();
        var schedule = await SocialSchedule.ReadAsync(db, socialId, WeekRows.Around(now, date), cancellationToken);
        if (schedule?.Weeks.Week(date, now) is not { } week)
        {
            return TypedResults.NotFound();
        }

        var outs = await db.SocialReplies
            .Where(r => r.SocialId == socialId && r.Date == date && r.Answer == SocialAnswer.Out && r.PlayerId != null)
            .OrderBy(r => r.Player!.Name)
            .ThenBy(r => r.PlayerId)
            .Select(r => new NamedPlayer(r.Player!.Id, r.Player.Name))
            .ToListAsync(cancellationToken);
        if (!schedule.Social.InvitationOnly || week.Status is not (SocialSessionStatus.Open or SocialSessionStatus.Started))
        {
            return TypedResults.Ok(new GetSocialOtherRepliesResponse(outs, []));
        }

        var unanswered = await WeekOpening.PlayersToTellAsync(db, schedule.Social, date, cancellationToken);
        var noReply = await db.Players
            .Where(p => unanswered.Contains(p.Id))
            .OrderBy(p => p.Name)
            .ThenBy(p => p.Id)
            .Select(p => new NamedPlayer(p.Id, p.Name))
            .ToListAsync(cancellationToken);
        return TypedResults.Ok(new GetSocialOtherRepliesResponse(outs, noReply));
    }
}
