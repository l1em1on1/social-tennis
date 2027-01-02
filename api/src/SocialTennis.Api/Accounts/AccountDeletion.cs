using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Auth;
using SocialTennis.Api.Features.Challenges;
using SocialTennis.Api.Features.Games;
using SocialTennis.Api.Features.Leagues;
using SocialTennis.Api.Features.Players;
using SocialTennis.Api.Features.Socials;
using SocialTennis.Api.Membership;
using SocialTennis.Api.Notifications;
using SocialTennis.Api.Roles;

namespace SocialTennis.Api.Accounts;

/// <summary>
/// ADR-0024. Places on ladders, Teams, Games, Scores and their history stay, under the name "Former player", so nobody
/// else's results change. The email can sign up again as a new, empty account. A top-level folder, since a job calls it
/// as well as an endpoint (docs/agents/api-endpoints.md).
/// Locks in this order, so it can't deadlock with anything taking a subset of them: roles, the email's sign-in links,
/// its admission, then for each League by id its entry lock and its results lock, then each Social by id, then each
/// Player's default times by id, then each Challenge by id.
/// </summary>
public static class AccountDeletion
{
    public enum Outcome
    {
        Deleted,
        NotFound,

        OwnAccount,

        /// <summary>The configuration would let them straight back.</summary>
        AdminBySetting,

        /// <summary>No address is configured to fall back on.</summary>
        LastAdmin,

        /// <summary>For the retention job: since it chose them.</summary>
        SignedInSince,
    }

    /// <summary>
    /// ByUserId is null for a job. LastSignedInBefore is checked under the email's sign-in lock, so someone signing in
    /// as the retention job runs stays.
    /// </summary>
    public static async Task<Outcome> DeleteAsync(
        TennisDbContext db,
        AuthOptions auth,
        Notifier notifier,
        Guid userId,
        Guid? byUserId,
        DateTimeOffset now,
        DateTimeOffset? lastSignedInBefore,
        CancellationToken cancellationToken)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        await AdminRoleRules.TakeRolesLockAsync(db, cancellationToken);

        var user = await db.Users
            .Where(u => u.Id == userId)
            .Select(u => new { u.Email, u.Roles })
            .SingleOrDefaultAsync(cancellationToken);
        if (user is null)
        {
            return Outcome.NotFound;
        }

        if (userId == byUserId)
        {
            return Outcome.OwnAccount;
        }

        if (auth.IsAdminEmail(user.Email))
        {
            return Outcome.AdminBySetting;
        }

        if (user.Roles.HasFlag(UserRoles.Admin))
        {
            var otherAdmins = await db.Users
                .CountAsync(u => u.Id != userId && (u.Roles & UserRoles.Admin) != 0, cancellationToken);
            if (AdminRoleRules.CanRemoveAdmin(false, auth.HasAdminEmails, otherAdmins) == AdminRoleRules.Refusal.LastAdmin)
            {
                return Outcome.LastAdmin;
            }
        }

        await AddressLock.TakeAsync(db, user.Email, cancellationToken);
        if (lastSignedInBefore is { } before
            && !await db.Users.AnyAsync(u => u.Id == userId && u.LastSignedInAt != null && u.LastSignedInAt < before, cancellationToken))
        {
            return Outcome.SignedInSince;
        }

        await ClubAdmission.TakeEmailLockAsync(db, user.Email, cancellationToken);

        var players = await db.Players.Where(p => p.UserId == userId).Select(p => p.Id).ToListAsync(cancellationToken);
        var socials = await TakeLocksAsync(db, userId, players, cancellationToken);
        var challenges = await LeftChallenge.CancelAsync(db, players, null, now, cancellationToken);
        await ForgetPlayersAsync(db, userId, players, cancellationToken);
        await ForgetWhoActedAsync(db, userId, cancellationToken);
        var gaps = await LeaveSocialsAsync(db, socials, players, now, cancellationToken);

        await db.MagicLinkTokens.Where(t => t.Email == user.Email).ExecuteDeleteAsync(cancellationToken);
        await db.ClubInvites.Where(i => i.Email == user.Email).ExecuteDeleteAsync(cancellationToken);
        // Sessions, external logins and roles in Clubs go with the User (cascade).
        await db.Users.Where(u => u.Id == userId).ExecuteDeleteAsync(cancellationToken);

        await transaction.CommitAsync(cancellationToken);
        LeftChallenge.Raise(notifier, challenges, byUserId);
        foreach (var (clubId, made) in gaps)
        {
            SocialGaps.Raise(notifier, made, clubId, byUserId);
        }

        return Outcome.Deleted;
    }

    /// <summary>Each kind in id order. Gives the Socials they replied to, now locked.</summary>
    private static async Task<List<Guid>> TakeLocksAsync(
        TennisDbContext db, Guid userId, List<Guid> players, CancellationToken cancellationToken)
    {
        var leagues = await db.Leagues
            .Where(l => l.Participants.Any(p => players.Contains(p.PlayerId))
                || db.LeagueJoinRequests.Any(r => r.LeagueId == l.Id
                    && (players.Contains(r.PlayerId) || (r.PartnerId != null && players.Contains(r.PartnerId.Value))))
                || db.Scores.Any(s => s.LeagueId == l.Id && s.SubmittedByUserId == userId)
                || db.ScoreChanges.Any(c => c.LeagueId == l.Id && c.ByUserId == userId)
                || db.Games.Any(g => g.LeagueId == l.Id && g.VoidedByUserId == userId)
                || db.GameSubstitutes.Any(s => s.LeagueId == l.Id && (players.Contains(s.SubstitutePlayerId) || s.NamedByUserId == userId)))
            .Select(l => l.Id)
            .OrderBy(id => id)
            .ToListAsync(cancellationToken);
        foreach (var leagueId in leagues)
        {
            await LeagueEntryLock.TakeAsync(db, leagueId, cancellationToken);
            await LeagueResultsLock.TakeAsync(db, leagueId, cancellationToken);
        }

        var socials = await db.SocialReplies
            .Where(r => r.PlayerId != null && players.Contains(r.PlayerId.Value))
            .Select(r => r.SocialId)
            .Distinct()
            .OrderBy(id => id)
            .ToListAsync(cancellationToken);
        foreach (var socialId in socials)
        {
            await SocialLock.TakeAsync(db, socialId, cancellationToken);
        }

        foreach (var playerId in players.Order())
        {
            await DefaultTimesLock.TakeAsync(db, playerId, cancellationToken);
        }

        return socials;
    }

    private static async Task ForgetPlayersAsync(
        TennisDbContext db, Guid userId, List<Guid> players, CancellationToken cancellationToken)
    {
        await db.Players
            .Where(p => p.UserId == userId)
            .ExecuteUpdateAsync(
                set => set
                    .SetProperty(p => p.Name, Player.FormerPlayerName)
                    .SetProperty(p => p.Gender, (PlayerGender?)null)
                    .SetProperty(p => p.UserId, (Guid?)null),
                cancellationToken);
        await db.ClubMemberships.Where(m => players.Contains(m.PlayerId)).ExecuteDeleteAsync(cancellationToken);
        // The days they picked and their default times are theirs alone: nobody's results depend on them.
        await db.AvailableDays.Where(d => players.Contains(d.PlayerId)).ExecuteDeleteAsync(cancellationToken);
        await db.DefaultTimes.Where(t => players.Contains(t.PlayerId)).ExecuteDeleteAsync(cancellationToken);
        await db.LeagueJoinRequests
            .Where(r => players.Contains(r.PlayerId)
                || (r.Status == LeagueJoinRequestStatus.Pending && r.PartnerId != null && players.Contains(r.PartnerId.Value)))
            .ExecuteDeleteAsync(cancellationToken);
        // Their own words. What they said of the Score stays.
        await db.ScoreConfirmations
            .Where(c => c.AnsweredById != null && players.Contains(c.AnsweredById.Value))
            .ExecuteUpdateAsync(set => set.SetProperty(c => c.Note, (string?)null), cancellationToken);
        // Standing in a Game not yet played: a Former player can't play it, so the regular plays again. One who played
        // stays in the record.
        await db.GameSubstitutes
            .Where(s => players.Contains(s.SubstitutePlayerId) && s.Game.Score == null)
            .ExecuteDeleteAsync(cancellationToken);
    }

    private static async Task ForgetWhoActedAsync(TennisDbContext db, Guid userId, CancellationToken cancellationToken)
    {
        await db.Scores
            .Where(s => s.SubmittedByUserId == userId)
            .ExecuteUpdateAsync(set => set.SetProperty(s => s.SubmittedByUserId, (Guid?)null), cancellationToken);
        await db.ScoreChanges
            .Where(c => c.ByUserId == userId)
            .ExecuteUpdateAsync(set => set.SetProperty(c => c.ByUserId, (Guid?)null), cancellationToken);
        await db.Games
            .Where(g => g.VoidedByUserId == userId)
            .ExecuteUpdateAsync(set => set.SetProperty(g => g.VoidedByUserId, (Guid?)null), cancellationToken);
        await db.GameSubstitutes
            .Where(s => s.NamedByUserId == userId)
            .ExecuteUpdateAsync(set => set.SetProperty(s => s.NamedByUserId, (Guid?)null), cancellationToken);
    }

    /// <summary>Replies to weeks started stay, as a Former player's.</summary>
    private static async Task<List<(Guid ClubId, IReadOnlyList<SocialGap> Made)>> LeaveSocialsAsync(
        TennisDbContext db,
        List<Guid> socials,
        List<Guid> players,
        DateTimeOffset now,
        CancellationToken cancellationToken)
    {
        // Most accounts the retention job deletes never replied to a Social: nothing to read for them.
        if (socials.Count == 0)
        {
            return [];
        }

        // Untracked: the retention job deletes one account after another in one context, and a Social may change between.
        var schedules = await SocialSchedule.ReadAsync(db, socials, WeekRows.Around(now), cancellationToken);
        // A Social may have gone while account deletion waited for its lock.
        var toCome = schedules.ToDictionary(pair => pair.Key, pair => pair.Value.Weeks.ToStart(now).Select(w => w.Date).ToList());
        // A draw hangs off its week, not its replies, so the weeks drawn are the same before the replies go.
        var dates = toCome.Values.SelectMany(weeks => weeks).Distinct().ToList();
        var drawn = (await db.SocialDraws
                .Where(d => socials.Contains(d.SocialId) && dates.Contains(d.Date))
                .Select(d => new { d.SocialId, d.Date })
                .ToListAsync(cancellationToken))
            .Where(d => toCome[d.SocialId].Contains(d.Date))
            .ToLookup(d => d.SocialId, d => d.Date);
        List<(Guid, IReadOnlyList<SocialGap>)> gaps = [];
        foreach (var (socialId, schedule) in schedules)
        {
            var weeks = toCome[socialId];
            var before = await SocialGaps.BeforeAsync(db, schedule, now, cancellationToken);
            await db.SocialReplies
                .Where(r => r.SocialId == socialId && weeks.Contains(r.Date) && r.PlayerId != null && players.Contains(r.PlayerId.Value))
                .ExecuteDeleteAsync(cancellationToken);
            // Their place in a week's draw emptied with the reply, and stays empty for a manager to fill.
            foreach (var date in drawn[socialId].Order())
            {
                await SocialDrawing.FollowAsync(db, socialId, date, cancellationToken);
            }

            gaps.Add((schedule.Social.ClubId, await before.MadeAsync(cancellationToken)));
        }

        return gaps;
    }
}
