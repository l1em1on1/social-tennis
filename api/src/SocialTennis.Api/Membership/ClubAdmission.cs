using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Membership;

/// <summary>
/// An invite is used up as it lets in the Players its email's User holds, so invites exist only while that User holds
/// no Player. Once a User holds an approved member of a Club, every Player they add, or that asks, is a member at once.
/// Here since several features apply it.
/// </summary>
internal static class ClubAdmission
{
    /// <summary>
    /// Every write that decides admission for an email takes this first: without it, an invite made while that User
    /// adds a Player can miss the new Player, because neither sees the other's uncommitted row.
    /// </summary>
    public static Task<IDbContextTransaction> LockEmailAsync(
        TennisDbContext db, string normalizedEmail, CancellationToken cancellationToken) =>
        AdvisoryLocks.BeginAsync(db, AdvisoryLock.Admission, normalizedEmail, cancellationToken);

    /// <summary>In one order, so two callers naming the same people can't deadlock.</summary>
    public static async Task TakeEmailLocksAsync(TennisDbContext db, IEnumerable<string> normalizedEmails, CancellationToken cancellationToken)
    {
        foreach (var email in normalizedEmails.Distinct().Order(StringComparer.Ordinal))
        {
            await TakeEmailLockAsync(db, email, cancellationToken);
        }
    }

    public static Task TakeEmailLockAsync(TennisDbContext db, string normalizedEmail, CancellationToken cancellationToken) =>
        AdvisoryLocks.TakeAsync(db, AdvisoryLock.Admission, normalizedEmail, cancellationToken);

    /// <summary>
    /// Call it holding <see cref="LockEmailAsync"/>, before saving. Returns how many Players the User holds, none if
    /// the email has no User yet.
    /// </summary>
    public static async Task<int> LetInAsync(
        TennisDbContext db, string normalizedEmail, Guid clubId, DateTimeOffset now, CancellationToken cancellationToken)
    {
        var players = await db.Players
            .Where(p => p.User != null && p.User.Email == normalizedEmail)
            .Select(p => new { p.Id, IsMember = p.Memberships.Any(m => m.ClubId == clubId) })
            .ToListAsync(cancellationToken);
        foreach (var player in players.Where(p => !p.IsMember))
        {
            db.ClubMemberships.Add(Membership(clubId, player.Id, ClubMembershipStatus.Active, now));
        }

        // Waiting requests become memberships in one conditional update, which
        // skips a row that's gone rather than failing. A Player leaving takes the
        // same lock as this does (LeaveClub), so it can't be in the middle of this.
        var waiting = players.Where(p => p.IsMember).Select(p => p.Id).ToList();
        await db.ClubMemberships
            .Where(m => m.ClubId == clubId && waiting.Contains(m.PlayerId))
            .ExecuteUpdateAsync(set => set.SetProperty(m => m.Status, ClubMembershipStatus.Active), cancellationToken);
        return players.Count;
    }

    /// <summary>
    /// One a Manager adds reaches no other Club but by that Club's own invite. Call it holding
    /// <see cref="LockEmailAsync"/>, before saving. Except is a Club the caller has already added the Player to.
    /// </summary>
    public static async Task AdmitNewPlayerAsync(
        TennisDbContext db,
        Guid userId,
        string normalizedEmail,
        Guid playerId,
        DateTimeOffset now,
        bool addedByUser,
        Guid? except,
        CancellationToken cancellationToken)
    {
        var invited = await db.ClubInvites
            .Where(i => i.Email == normalizedEmail)
            .Select(i => i.ClubId)
            .ToListAsync(cancellationToken);
        var memberOf = await ClubMembers.Active(db)
            .Where(m => m.Player.UserId == userId)
            .Select(m => m.ClubId)
            .ToListAsync(cancellationToken);

        foreach (var clubId in invited.Concat(addedByUser ? memberOf : []).Distinct().Where(id => id != except))
        {
            db.ClubMemberships.Add(Membership(clubId, playerId, ClubMembershipStatus.Active, now));
        }

        // They let the User in, so their requests waiting in those Clubs go too.
        foreach (var clubId in invited.Except(memberOf))
        {
            await ApproveWaitingAsync(db, userId, clubId, cancellationToken);
        }

        await UseUpInvitesAsync(db, normalizedEmail, null, cancellationToken);
    }

    /// <summary>
    /// Every path that lets a User in calls this. A conditional update, so a request taken back at the same moment is
    /// skipped.
    /// </summary>
    public static Task<int> ApproveWaitingAsync(
        TennisDbContext db, Guid userId, Guid clubId, CancellationToken cancellationToken) =>
        db.ClubMemberships
            .Where(m => m.ClubId == clubId && m.Status == ClubMembershipStatus.Pending && m.Player.UserId == userId)
            .ExecuteUpdateAsync(set => set.SetProperty(m => m.Status, ClubMembershipStatus.Active), cancellationToken);

    public static Task<int> UseUpInvitesAsync(
        TennisDbContext db, string normalizedEmail, Guid? clubId, CancellationToken cancellationToken) =>
        db.ClubInvites
            .Where(i => i.Email == normalizedEmail && (clubId == null || i.ClubId == clubId))
            .ExecuteDeleteAsync(cancellationToken);

    public static ClubMembership Membership(Guid clubId, Guid playerId, ClubMembershipStatus status, DateTimeOffset now) =>
        new() { ClubId = clubId, PlayerId = playerId, Status = status, RequestedAt = now };
}
