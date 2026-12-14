using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Access;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Socials.Contracts;

namespace SocialTennis.Api.Features.Socials;

/// <summary>
/// The members of a Social's Club its manager could add to a week's list, by name: every member who isn't In
/// that week, whatever the limits. A Social manager sees names alone, and a manager of the Club their emails too, as
/// for a League's (ADR-0024). With them, which Rating the Club uses, for the guest's form beside them.
/// </summary>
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
        var schedule = await SocialSchedule.LoadAsync(db, socialId, cancellationToken);
        if (schedule?.Weeks.Week(date, clock.GetUtcNow()) is null)
        {
            return TypedResults.NotFound();
        }

        var clubId = schedule.Social.ClubId;
        var emails = await access.RunsClubAsync(user, clubId, cancellationToken);
        var players = await db.ClubMemberships
            .Where(m => m.ClubId == clubId && m.Status == ClubMembershipStatus.Active
                && !db.SocialReplies.Any(r => r.SocialId == socialId && r.Date == date && r.PlayerId == m.PlayerId && r.Answer == SocialAnswer.In))
            .OrderBy(m => m.Player.Name)
            .ThenBy(m => m.PlayerId)
            .Select(m => new SocialAddablePlayer(m.PlayerId, m.Player.Name, emails ? m.Player.User!.Email : null))
            .ToListAsync(cancellationToken);

        return TypedResults.Ok(new GetSocialAddablePlayersResponse(players, new PageInfo(players.Count), schedule.Social.Club.UsesWorkedOutRating));
    }
}
