using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Features.PastResults;

/// <summary>
/// A Club's unclaimed Players (<see cref="ClubMembershipStatus.Unclaimed"/>): made when its Past results are saved, one
/// for each name that matches no one, and removed with them. Saving and removing both change them, holding the Club's
/// <see cref="PastResultsLock"/>, as a manager giving one to someone does, so one is never given away as it's removed.
/// </summary>
internal static class UnclaimedPlayers
{
    /// <summary>A Player for a name, held by no User, in the Club with its Level, if given one, from now.</summary>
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

    /// <summary>
    /// Deletes the Club's unclaimed Players but <paramref name="kept"/>, with their memberships, Levels and names. One
    /// claimed is a member, and stays.
    /// </summary>
    public static Task<int> RemoveAsync(TennisDbContext db, Guid clubId, IReadOnlyCollection<Guid> kept, CancellationToken cancellationToken) =>
        db.Players
            .Where(p => p.Memberships.Any(m => m.ClubId == clubId && m.Status == ClubMembershipStatus.Unclaimed) && !kept.Contains(p.Id))
            .ExecuteDeleteAsync(cancellationToken);
}
