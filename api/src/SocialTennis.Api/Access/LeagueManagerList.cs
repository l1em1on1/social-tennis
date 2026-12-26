using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Access;

/// <summary>
/// Those it's given to, while they hold a role that runs Leagues in its Club: the others get it back with the role.
/// </summary>
public static class LeagueManagerList
{
    public static IQueryable<LeagueManager> Running(TennisDbContext db, Guid leagueId) =>
        LeagueRunners.Given(db).Where(m => m.LeagueId == leagueId);

    public static async Task<IReadOnlyList<LeagueManagerRow>> OfAsync(TennisDbContext db, Guid leagueId, CancellationToken cancellationToken) =>
        await Running(db, leagueId)
            .OrderBy(m => m.AssignedAt)
            .ThenBy(m => m.UserId)
            .Select(m => new LeagueManagerRow(
                m.UserId,
                m.User.Email,
                ClubMembers.Active(db)
                    .Where(c => c.ClubId == m.League.ClubId && c.Player.UserId == m.UserId)
                    .OrderBy(c => c.Player.CreatedAt)
                    .ThenBy(c => c.PlayerId)
                    .Select(c => c.Player.Name)
                    .FirstOrDefault()))
            .ToListAsync(cancellationToken);

    public static async Task<IReadOnlyList<LeagueManagerName>> NamesAsync(TennisDbContext db, Guid leagueId, CancellationToken cancellationToken) =>
        [.. (await OfAsync(db, leagueId, cancellationToken)).Select(m => new LeagueManagerName(m.Name))];
}

/// <summary>Name is null for someone with no Player in the League's Club.</summary>
public sealed record LeagueManagerRow(Guid UserId, string Email, string? Name);
