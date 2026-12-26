using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.Socials;

/// <summary>Emails only for a manager of the Club (ADR-0024).</summary>
public static class GetSocialAddablePlayers
{
    public static async Task<Results<Ok<GetSocialAddablePlayersResponse>, NotFound>> HandleAsync(
        Guid socialId,
        DateOnly date,
        ClaimsPrincipal user,
        TennisDbContext db,
        ManagerAccess access,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        var now = clock.GetUtcNow();
        var schedule = await SocialSchedule.ReadAsync(db, socialId, WeekRows.Around(now, date), cancellationToken);
        if (schedule?.Weeks.Week(date, now) is null)
        {
            return TypedResults.NotFound();
        }

        var clubId = schedule.Social.ClubId;
        var emails = await access.RunsClubAsync(user, clubId, cancellationToken);
        var players = await ClubMembers.Active(db)
            .Where(m => m.ClubId == clubId
                && !db.SocialReplies.Any(r => r.SocialId == socialId && r.Date == date && r.PlayerId == m.PlayerId && r.Answer == SocialAnswer.In))
            .OrderBy(m => m.Player.Name)
            .ThenBy(m => m.PlayerId)
            .Select(m => new SocialAddablePlayer(m.PlayerId, m.Player.Name, emails ? m.Player.User!.Email : null))
            .ToListAsync(cancellationToken);

        return TypedResults.Ok(new GetSocialAddablePlayersResponse(players, new PageInfo(players.Count)));
    }
}
