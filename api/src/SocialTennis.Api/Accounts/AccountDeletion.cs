using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Auth;
using SocialTennis.Api.Features.Games;
using SocialTennis.Api.Features.Leagues;
using SocialTennis.Api.Features.Players;
using SocialTennis.Api.Features.Socials;
using SocialTennis.Api.Membership;
using SocialTennis.Api.Notifications;
using SocialTennis.Api.Roles;

namespace SocialTennis.Api.Accounts;

/// <summary>
/// Deleting a User (ADR-0024): an Admin does it for someone who asked to
/// be forgotten, and the 24-month retention job uses it too. Its own
/// top-level folder, since a job calls it as well as an endpoint
/// (docs/agents/api-endpoints.md).
/// </summary>
/// <remarks>
/// <list type="bullet">
/// <item><b>Their Players become Former players:</b> named "Former player", Gender cleared, held by
/// nobody. Places on ladders, Teams, Games, Scores and their history stay, so nobody else's
/// results change. A running ladder still gives them Games at the next Stage: the Manager withdraws
/// their Team, or marks each Game not played.</item>
/// <item><b>Memberships and requests go:</b> the Players leave their Clubs, with the Level and Rating
/// each Club gave them, and their League join requests go, with waiting requests that name one of
/// them as partner.</item>
/// <item><b>Substitutes:</b> one of their Players named to stand in a Game not yet played is taken
/// off it, so its regular plays again; who played a Game already scored stays recorded.</item>
/// <item><b>Replies to Socials:</b> their Players' replies to the weeks still to start go, so the next one
/// waiting moves up, as a Substitute in a Game not yet played does; those to weeks started stay, as "Former player",
/// like a Game they played. A week's draw made already leaves their place empty.</item>
/// <item><b>The User leaves no trace:</b> Scores, changes, not-played marks and Substitutes they made keep no
/// pointer to them (a Manager's override then reads "A manager"). Their sessions, sign-in links and
/// the invites for their email go, then the User. The email can sign up again as a new, empty
/// account.</item>
/// </list>
/// Locks, in this order, so it can't deadlock with anything taking a subset of them: roles (the
/// last-Admin check), the email's sign-in links, its admission, then for each League it touches,
/// by id, the entry lock and the results lock, then each Social it touches, by id, then each of their Players'
/// default times, by id.
/// </remarks>
public static class AccountDeletion
{
    public enum Outcome
    {
        Deleted,
        NotFound,

        /// <summary>An Admin can't delete themselves: another Admin can.</summary>
        OwnAccount,

        /// <summary>Their email is an Admin in the app's configuration, which would let them straight back.</summary>
        AdminBySetting,

        /// <summary>They are the only Admin, and no address is configured to fall back on.</summary>
        LastAdmin,

        /// <summary>For the retention job: they have signed in since it chose them, so they stay.</summary>
        SignedInSince,
    }

    /// <param name="byUserId">The Admin deleting, refused for their own account; none for a job.</param>
    /// <param name="now">From the injected clock (ADR-0016): which weeks of a Social have started.</param>
    /// <param name="lastSignedInBefore">
    /// For the retention job: delete only if they last signed in before this, checked under the
    /// email's sign-in lock, so someone signing in as the job runs stays.
    /// </param>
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

        await db.Scores
            .Where(s => s.SubmittedByUserId == userId)
            .ExecuteUpdateAsync(set => set.SetProperty(s => s.SubmittedByUserId, (Guid?)null), cancellationToken);
        await db.ScoreChanges
            .Where(c => c.ByUserId == userId)
            .ExecuteUpdateAsync(set => set.SetProperty(c => c.ByUserId, (Guid?)null), cancellationToken);
        await db.Games
            .Where(g => g.VoidedByUserId == userId)
            .ExecuteUpdateAsync(set => set.SetProperty(g => g.VoidedByUserId, (Guid?)null), cancellationToken);
        // A Substitute they named stays, naming nobody. One of their Players standing in a Game not yet played goes:
        // a Former player can't play it, so the regular plays again. One who played stays in the record.
        await db.GameSubstitutes
            .Where(s => s.NamedByUserId == userId)
            .ExecuteUpdateAsync(set => set.SetProperty(s => s.NamedByUserId, (Guid?)null), cancellationToken);
        await db.GameSubstitutes
            .Where(s => players.Contains(s.SubstitutePlayerId) && s.Game.Score == null)
            .ExecuteDeleteAsync(cancellationToken);

        var gaps = await LeaveSocialsAsync(db, socials, players, now, cancellationToken);

        await db.MagicLinkTokens.Where(t => t.Email == user.Email).ExecuteDeleteAsync(cancellationToken);
        await db.ClubInvites.Where(i => i.Email == user.Email).ExecuteDeleteAsync(cancellationToken);
        // Sessions, external logins and roles in Clubs go with the User (cascade).
        await db.Users.Where(u => u.Id == userId).ExecuteDeleteAsync(cancellationToken);

        await transaction.CommitAsync(cancellationToken);
        foreach (var (clubId, made) in gaps)
        {
            SocialGaps.Raise(notifier, made, clubId, byUserId);
        }

        return Outcome.Deleted;
    }

    /// <summary>
    /// A Former player won't come to a Social: their replies to the weeks still to start go, those past the range
    /// too. The next one waiting moves up, or once there's a draw, their place stays empty for a manager to fill. Those
    /// to weeks started stay, as Former player's.
    /// </summary>
    /// <returns>The gaps that leaves, by Club, to raise after the commit.</returns>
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
        var toCome = socials.ToDictionary(id => id, id => schedules[id].Weeks.ToStart(now).Select(w => w.Date).ToList());
        // A draw hangs off its week, not its replies, so the weeks drawn are the same before the replies go.
        var dates = toCome.Values.SelectMany(weeks => weeks).Distinct().ToList();
        var drawn = (await db.SocialDraws
                .Where(d => socials.Contains(d.SocialId) && dates.Contains(d.Date))
                .Select(d => new { d.SocialId, d.Date })
                .ToListAsync(cancellationToken))
            .Where(d => toCome[d.SocialId].Contains(d.Date))
            .ToLookup(d => d.SocialId, d => d.Date);
        List<(Guid, IReadOnlyList<SocialGap>)> gaps = [];
        foreach (var socialId in socials)
        {
            var weeks = toCome[socialId];
            var before = await SocialGaps.BeforeAsync(db, schedules[socialId], now, cancellationToken);
            await db.SocialReplies
                .Where(r => r.SocialId == socialId && weeks.Contains(r.Date) && r.PlayerId != null && players.Contains(r.PlayerId.Value))
                .ExecuteDeleteAsync(cancellationToken);
            // Their place in a week's draw emptied with the reply, and stays empty for a manager to fill.
            foreach (var date in drawn[socialId].Order())
            {
                await SocialDrawing.FollowAsync(db, socialId, date, cancellationToken);
            }

            gaps.Add((schedules[socialId].Social.ClubId, await before.MadeAsync(cancellationToken)));
        }

        return gaps;
    }
}
