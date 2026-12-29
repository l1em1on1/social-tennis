using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.PastResults;

/// <summary>
/// Made and removed as Past results are saved and removed, and given away, all under <see cref="PastResultsLock"/>, so
/// one is never given away as it's removed.
/// </summary>
internal static class UnclaimedPlayers
{
    public static Guid Add(TennisDbContext db, Guid clubId, string name, int? level, DateTimeOffset now)
    {
        var player = new Player { Id = Guid.NewGuid(), Name = name, CreatedAt = now };
        db.Players.Add(player);
        var membership = ClubAdmission.Membership(clubId, player.Id, ClubMembershipStatus.Unclaimed, now);
        membership.Level = level;
        db.ClubMemberships.Add(membership);
        // Recorded as a manager's Level is: the replay starts the Rating from it, before their first past game.
        if (level is not null)
        {
            db.LevelChanges.Add(new LevelChange { PlayerId = player.Id, ClubId = clubId, Level = level, ChangedAt = now });
        }

        return player.Id;
    }

    /// <summary>One claimed is a member, and stays.</summary>
    public static Task<int> RemoveAsync(TennisDbContext db, Guid clubId, IReadOnlyCollection<Guid> kept, CancellationToken cancellationToken) =>
        db.Players
            .Where(p => p.Memberships.Any(m => m.ClubId == clubId && m.Status == ClubMembershipStatus.Unclaimed) && !kept.Contains(p.Id)
                && !db.PastResultPlayers.Any(b => b.PlayerId == p.Id))
            .ExecuteDeleteAsync(cancellationToken);
}
