using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Access;

/// <summary>
/// The one place that decides what a User may do as a manager (ADR-0017, ADR-0003). The named policies ask it
/// (<see cref="ManagerAuthorizationHandler"/>), and so do handlers whose routes are for a League's Players as well as
/// its managers.
/// An Admin is let through without a look: what isn't there is the handler's 404. Anyone else is refused if they can
/// see what they asked about, and otherwise it's hidden from them.
/// Read afresh in each request, so a role granted or removed counts from the next one. Within a request, whether they
/// run a Club, a League or a Social is remembered: a handler that changes roles asks before it changes them.
/// </summary>
public sealed class ManagerAccess(TennisDbContext db)
{
    private enum Runnable
    {
        Club,
        League,
        Social,
    }

    private readonly Dictionary<(Runnable What, Guid Id, Guid UserId), bool> runs = [];

    public async Task<bool> RunsAnythingAsync(ClaimsPrincipal user, CancellationToken cancellationToken)
    {
        if (user.IsInRole(SessionRoles.Admin))
        {
            return true;
        }

        return await StandingIn(user.UserId()).AnyAsync(cancellationToken);
    }

    /// <summary>One query: GET /auth/me asks on every page.</summary>
    public async Task<ManagerRoles> RolesAsync(ClaimsPrincipal user, CancellationToken cancellationToken)
    {
        if (user.IsInRole(SessionRoles.Admin))
        {
            return new ManagerRoles(RunsLeagues: true, RunsAClub: true, RunsSocials: true, RunsCoaching: true);
        }

        var userId = user.UserId();
        // EF Core inlines each IQueryable as a subquery of this one (EF 9's "inlined uncorrelated subqueries").
        var leagueRoles = LeagueRoles;
        var managed = ClubManagers.ManagedBy(db, userId);
        var socialRoles = SocialRoles;
        var coachingRoles = CoachingRoles;
        var roles = await db.Users
            .Where(u => u.Id == userId)
            .Select(_ => new ManagerRoles(
                leagueRoles.Any(r => r.UserId == userId),
                managed.Any(),
                socialRoles.Any(r => r.UserId == userId),
                coachingRoles.Any(r => r.UserId == userId)))
            .SingleOrDefaultAsync(cancellationToken);
        return roles ?? new ManagerRoles(RunsLeagues: false, RunsAClub: false, RunsSocials: false, RunsCoaching: false);
    }

    public async Task<IReadOnlyList<ClubStanding>> ClubsAsync(ClaimsPrincipal user, CancellationToken cancellationToken)
    {
        var admin = user.IsInRole(SessionRoles.Admin);
        var userId = user.UserId();
        var standing = StandingIn(userId);
        var managed = ClubManagers.ManagedBy(db, userId);
        var clubs = admin ? db.Clubs : db.Clubs.Where(c => standing.Contains(c.Id));
        return await clubs
            .OrderBy(c => c.Name)
            .ThenBy(c => c.Id)
            .Select(c => new ClubStanding(
                c.Id,
                c.Name,
                admin || managed.Contains(c.Id),
                admin || LeagueRoles.Any(r => r.ClubId == c.Id && r.UserId == userId),
                admin || SocialRoles.Any(r => r.ClubId == c.Id && r.UserId == userId),
                admin || CoachingRoles.Any(r => r.ClubId == c.Id && r.UserId == userId),
                c.TimeZone))
            .ToListAsync(cancellationToken);
    }

    public IQueryable<League> LeaguesRunIn(ClaimsPrincipal user, Guid clubId)
    {
        var inClub = db.Leagues.Where(l => l.ClubId == clubId);
        if (user.IsInRole(SessionRoles.Admin))
        {
            return inClub;
        }

        var userId = user.UserId();
        var managed = ClubManagers.ManagedBy(db, userId);
        var given = GivenLeagues(userId);
        return inClub.Where(l =>
            managed.Contains(clubId)
            || given.Any(m => m.LeagueId == l.Id));
    }

    public Task<ManagerAnswer> ClubManagerAsync(ClaimsPrincipal user, Guid clubId, CancellationToken cancellationToken) =>
        AnswerAsync(user, ClubOf(clubId), _ => RunsClubAsync(user, clubId, cancellationToken), null, cancellationToken);

    public Task<ManagerAnswer> ClubStaffAsync(ClaimsPrincipal user, Guid clubId, CancellationToken cancellationToken)
    {
        var clubs = ClubOf(clubId);
        return AnswerAsync(
            user, clubs, userId => StandingIn(userId).AnyAsync(id => clubs.Contains(id), cancellationToken), null, cancellationToken);
    }

    public Task<ManagerAnswer> LeagueCreatorAsync(ClaimsPrincipal user, Guid clubId, CancellationToken cancellationToken)
    {
        var clubs = ClubOf(clubId);
        return AnswerAsync(
            user, clubs, userId => LeagueRoles.AnyAsync(r => r.UserId == userId && clubs.Contains(r.ClubId), cancellationToken), null, cancellationToken);
    }

    public Task<ManagerAnswer> LeagueManagerAsync(ClaimsPrincipal user, Guid leagueId, CancellationToken cancellationToken)
    {
        var league = db.Leagues.Where(l => l.Id == leagueId);
        return AnswerAsync(
            user, league.Select(l => l.ClubId), _ => RunsLeagueAsync(user, leagueId, cancellationToken), Participants(league), cancellationToken);
    }

    public Task<ManagerAnswer> LeagueManagerOfGameAsync(ClaimsPrincipal user, Guid gameId, CancellationToken cancellationToken)
    {
        var league = db.Games.Where(g => g.Id == gameId).Select(g => g.Stage.League);
        return AnswerAsync(
            user, league.Select(l => l.ClubId), userId => RunsLeagueAsync(userId, league, cancellationToken), Participants(league), cancellationToken);
    }

    public Task<bool> RunsLeagueAsync(ClaimsPrincipal user, Guid leagueId, CancellationToken cancellationToken) =>
        RememberedAsync(
            user, Runnable.League, leagueId, userId => RunsLeagueAsync(userId, db.Leagues.Where(l => l.Id == leagueId), cancellationToken));

    public Task<bool> RunsClubAsync(ClaimsPrincipal user, Guid clubId, CancellationToken cancellationToken) =>
        RememberedAsync(user, Runnable.Club, clubId, userId => RunsClubAsync(userId, ClubOf(clubId), cancellationToken));

    public Task<ManagerAnswer> SocialViewerAsync(ClaimsPrincipal user, Guid clubId, CancellationToken cancellationToken)
    {
        var clubs = ClubOf(clubId);
        return AnswerAsync(user, clubs, userId => SeesSocialsAsync(userId, clubs, cancellationToken), null, cancellationToken);
    }

    public Task<ManagerAnswer> SocialViewerOfSocialAsync(ClaimsPrincipal user, Guid socialId, CancellationToken cancellationToken)
    {
        // A Social they don't see has no Club, so the answer is the one for a Social that isn't there.
        var clubs = SeenSocials(user, db.Socials.Where(s => s.Id == socialId)).Select(s => s.ClubId);
        return AnswerAsync(user, clubs, userId => SeesSocialsAsync(userId, clubs, cancellationToken), null, cancellationToken);
    }

    /// <summary>
    /// Every one that isn't invitation only, and one that is if they run it, or hold a Player invited to it. The one
    /// filter every read that lists or shows a Social goes through, on top of <see cref="SocialViewerAsync"/>.
    /// </summary>
    public IQueryable<Social> SeenSocials(ClaimsPrincipal user, IQueryable<Social> socials)
    {
        if (user.IsInRole(SessionRoles.Admin))
        {
            return socials;
        }

        var userId = user.UserId();
        var managed = ClubManagers.ManagedBy(db, userId);
        var given = GivenSocials(userId);
        var theirs = ClubMembers.Active(db).Where(m => m.Player.UserId == userId);
        return socials.Where(s =>
            !s.InvitationOnly
            || managed.Contains(s.ClubId)
            || given.Any(m => m.SocialId == s.Id)
            || theirs.Any(m => m.ClubId == s.ClubId && db.SocialInvitations.Any(i => i.SocialId == s.Id && i.PlayerId == m.PlayerId)));
    }

    public Task<ManagerAnswer> SocialCreatorAsync(ClaimsPrincipal user, Guid clubId, CancellationToken cancellationToken)
    {
        var clubs = ClubOf(clubId);
        return AnswerAsync(
            user, clubs, userId => SocialRoles.AnyAsync(r => r.UserId == userId && clubs.Contains(r.ClubId), cancellationToken), null, cancellationToken);
    }

    /// <summary>One they don't see is hidden, as <see cref="SocialViewerOfSocialAsync"/> hides it.</summary>
    public Task<ManagerAnswer> SocialManagerAsync(ClaimsPrincipal user, Guid socialId, CancellationToken cancellationToken) =>
        AnswerAsync(
            user,
            SeenSocials(user, db.Socials.Where(s => s.Id == socialId)).Select(s => s.ClubId),
            _ => RunsSocialAsync(user, socialId, cancellationToken),
            null,
            cancellationToken);

    public Task<bool> RunsSocialAsync(ClaimsPrincipal user, Guid socialId, CancellationToken cancellationToken) =>
        RememberedAsync(user, Runnable.Social, socialId, userId =>
        {
            var managed = ClubManagers.ManagedBy(db, userId);
            var given = GivenSocials(userId);
            return db.Socials.AnyAsync(
                s => s.Id == socialId && (managed.Contains(s.ClubId) || given.Any(m => m.SocialId == s.Id)), cancellationToken);
        });

    public IQueryable<Social> SocialsRunIn(ClaimsPrincipal user, IReadOnlyCollection<Guid> clubIds)
    {
        var inClubs = db.Socials.Where(s => clubIds.Contains(s.ClubId));
        if (user.IsInRole(SessionRoles.Admin))
        {
            return inClubs;
        }

        var userId = user.UserId();
        var managed = ClubManagers.ManagedBy(db, userId);
        var given = GivenSocials(userId);
        return inClubs.Where(s =>
            managed.Contains(s.ClubId)
            || given.Any(m => m.SocialId == s.Id));
    }

    public Task<ManagerAnswer> CoachingManagerAsync(ClaimsPrincipal user, Guid clubId, CancellationToken cancellationToken)
    {
        var clubs = ClubOf(clubId);
        return AnswerAsync(
            user, clubs, userId => CoachingRoles.AnyAsync(r => r.UserId == userId && clubs.Contains(r.ClubId), cancellationToken), null, cancellationToken);
    }

    private IQueryable<SocialManager> GivenSocials(Guid userId) => SocialRunners.Given(db).Where(m => m.UserId == userId);

    private IQueryable<LeagueManager> GivenLeagues(Guid userId) => LeagueRunners.Given(db).Where(m => m.UserId == userId);

    private async Task<bool> SeesSocialsAsync(Guid userId, IQueryable<Guid> clubs, CancellationToken cancellationToken) =>
        await ClubMembers.Active(db).AnyAsync(m => m.Player.UserId == userId && clubs.Contains(m.ClubId), cancellationToken)
        || await SocialRoles.AnyAsync(r => r.UserId == userId && clubs.Contains(r.ClubId), cancellationToken);

    private Task<bool> RunsLeagueAsync(Guid userId, IQueryable<League> league, CancellationToken cancellationToken)
    {
        var managed = ClubManagers.ManagedBy(db, userId);
        var given = GivenLeagues(userId);
        return league.AnyAsync(l => managed.Contains(l.ClubId) || given.Any(m => m.LeagueId == l.Id), cancellationToken);
    }

    private async Task<bool> RememberedAsync(ClaimsPrincipal user, Runnable what, Guid id, Func<Guid, Task<bool>> read)
    {
        if (user.IsInRole(SessionRoles.Admin))
        {
            return true;
        }

        var userId = user.UserId();
        if (!runs.TryGetValue((what, id, userId), out var answer))
        {
            answer = await read(userId);
            runs[(what, id, userId)] = answer;
        }

        return answer;
    }

    private IQueryable<Guid> ClubOf(Guid clubId) => db.Clubs.Where(c => c.Id == clubId).Select(c => c.Id);

    /// <summary>A League or a Social they're given counts only with the role, so gives none of its own.</summary>
    private IQueryable<Guid> StandingIn(Guid userId) =>
        db.ClubRoles.Where(r => r.UserId == userId).Select(r => r.ClubId);

    private IQueryable<ClubRole> LeagueRoles =>
        db.ClubRoles.Where(r => r.Kind == ClubRoleKind.Manager || r.Kind == ClubRoleKind.LeagueManager);

    private IQueryable<ClubRole> SocialRoles =>
        db.ClubRoles.Where(r => r.Kind == ClubRoleKind.Manager || r.Kind == ClubRoleKind.SocialManager);

    private IQueryable<ClubRole> CoachingRoles =>
        db.ClubRoles.Where(r => r.Kind == ClubRoleKind.Manager || r.Kind == ClubRoleKind.CoachingManager);

    private Task<bool> RunsClubAsync(Guid userId, IQueryable<Guid> clubs, CancellationToken cancellationToken) =>
        ClubManagers.ManagedBy(db, userId).AnyAsync(id => clubs.Contains(id), cancellationToken);

    private Func<Guid, IQueryable<Guid>> Participants(IQueryable<League> league) =>
        userId => db.LeagueParticipants.Where(p => league.Any(l => l.Id == p.LeagueId) && p.Player.UserId == userId).Select(p => p.PlayerId);

    /// <summary>
    /// Clubs is the Club the thing is in: none if it isn't there. Theirs are the User's Players that let them see it
    /// when they aren't in its Club.
    /// </summary>
    private async Task<ManagerAnswer> AnswerAsync(
        ClaimsPrincipal user,
        IQueryable<Guid> clubs,
        Func<Guid, Task<bool>> allowed,
        Func<Guid, IQueryable<Guid>>? theirs,
        CancellationToken cancellationToken)
    {
        if (user.IsInRole(SessionRoles.Admin))
        {
            return ManagerAnswer.Allowed;
        }

        var userId = user.UserId();
        if (await allowed(userId))
        {
            return ManagerAnswer.Allowed;
        }

        // A member of the Club, anyone with standing there, and whoever plays in the League.
        var sees = await ClubMembers.Active(db).AnyAsync(m => m.Player.UserId == userId && clubs.Contains(m.ClubId), cancellationToken)
            || await StandingIn(userId).AnyAsync(id => clubs.Contains(id), cancellationToken);
        if (!sees && theirs is not null)
        {
            sees = await theirs(userId).AnyAsync(cancellationToken);
        }

        return sees ? ManagerAnswer.Refused : ManagerAnswer.Hidden;
    }
}
