using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Membership;

namespace SocialTennis.Api.Access;

/// <summary>
/// What the signed-in User may do as a manager, of which Club, League or
/// Player: the one place that decides it (ADR-0017, ADR-0003). The named
/// policies in the routing tables ask it (<see cref="ManagerAuthorizationHandler"/>),
/// and so do the handlers whose routes are for a League's Players as well as
/// its managers, which no policy alone can guard.
/// </summary>
/// <remarks>
/// <list type="bullet">
/// <item><b>An Admin</b> may do everything, everywhere. They are let through without a look: what isn't there is
/// the handler's 404.</item>
/// <item><b>A Club manager</b> runs their Club and every League in it.</item>
/// <item><b>A League manager</b> creates Leagues in a Club whose role they hold, and runs those they create or
/// are given while they hold it: taking the role takes what they run, and giving it back gives it back. A
/// role needs no League.</item>
/// <item><b>A Social manager</b> creates Socials in the Club whose role they hold, and runs those they create or
/// are given while they hold it. The role is standing in the Club, as a League manager's is, but over nothing of its
/// Leagues or members.</item>
/// <item><b>The Socials of a Club</b> are seen by its members, its Social managers and its managers. An invitation-only
/// one is seen only by those who run it and the Users holding a Player invited to it, and is hidden from anyone else, a
/// member of its Club too, on its managers' routes as well. One of its weeks is seen by those on that week's list too
/// (<see cref="SeenSocials"/>).</item>
/// <item><b>Anyone else</b> is refused if they can see what they asked about (a member of the Club, a participant
/// of the League, or with standing there), and otherwise it is hidden from them.</item>
/// </list>
/// Read afresh in each request, so granting or removing a role counts from the next one. Within a request, whether they
/// run a Club, a League or a Social is read once and remembered for whoever asks again; a handler that changes roles
/// asks before it changes them.
/// </remarks>
public sealed class ManagerAccess(TennisDbContext db)
{
    private enum Runnable
    {
        Club,
        League,
        Social,
    }

    private readonly Dictionary<(Runnable What, Guid Id, Guid UserId), bool> runs = [];

    /// <summary>Whether they manage anything at all: a Club, a League, or Socials.</summary>
    public async Task<bool> RunsAnythingAsync(ClaimsPrincipal user, CancellationToken cancellationToken)
    {
        if (user.IsInRole(SessionRoles.Admin))
        {
            return true;
        }

        return await StandingIn(user.UserId()).AnyAsync(cancellationToken);
    }

    /// <summary>What they run anywhere, in one query: <c>GET /auth/me</c> asks on every page. An Admin runs everything.</summary>
    public async Task<ManagerRoles> RolesAsync(ClaimsPrincipal user, CancellationToken cancellationToken)
    {
        if (user.IsInRole(SessionRoles.Admin))
        {
            return new ManagerRoles(RunsLeagues: true, RunsAClub: true, RunsSocials: true);
        }

        var userId = user.UserId();
        // EF Core inlines each IQueryable as a subquery of this one (EF 9's "inlined uncorrelated subqueries").
        var leagueRoles = LeagueRoles;
        var managed = ManagedClubs(userId);
        var socialRoles = SocialRoles;
        var roles = await db.Users
            .Where(u => u.Id == userId)
            .Select(_ => new ManagerRoles(
                leagueRoles.Any(r => r.UserId == userId),
                managed.Any(),
                socialRoles.Any(r => r.UserId == userId)))
            .SingleOrDefaultAsync(cancellationToken);
        return roles ?? new ManagerRoles(RunsLeagues: false, RunsAClub: false, RunsSocials: false);
    }

    /// <summary>The Clubs they have any standing in, by name, and what they may do in each: every Club for an Admin.</summary>
    public async Task<IReadOnlyList<ClubStanding>> ClubsAsync(ClaimsPrincipal user, CancellationToken cancellationToken)
    {
        var admin = user.IsInRole(SessionRoles.Admin);
        var userId = user.UserId();
        var standing = StandingIn(userId);
        var managed = ManagedClubs(userId);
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
                c.TimeZone))
            .ToListAsync(cancellationToken);
    }

    /// <summary>A Club's Leagues they run: all of them for its managers and Admins, and their own for a League manager.</summary>
    public IQueryable<League> LeaguesRunIn(ClaimsPrincipal user, Guid clubId)
    {
        var inClub = db.Leagues.Where(l => l.ClubId == clubId);
        if (user.IsInRole(SessionRoles.Admin))
        {
            return inClub;
        }

        var userId = user.UserId();
        var managed = ManagedClubs(userId);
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
        // A Club manager's role or a League manager's creates Leagues: it's what a League manager's is for.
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

    /// <summary>Whether they run this League: for a handler whose route is for its Players too.</summary>
    public Task<bool> RunsLeagueAsync(ClaimsPrincipal user, Guid leagueId, CancellationToken cancellationToken) =>
        RememberedAsync(
            user, Runnable.League, leagueId, userId => RunsLeagueAsync(userId, db.Leagues.Where(l => l.Id == leagueId), cancellationToken));

    /// <summary>
    /// Whether they run this Club: for a handler that shows its managers more, or lets them do more than a League's or a
    /// Social's own managers may.
    /// </summary>
    public Task<bool> RunsClubAsync(ClaimsPrincipal user, Guid clubId, CancellationToken cancellationToken) =>
        RememberedAsync(user, Runnable.Club, clubId, userId => RunsClubAsync(userId, ClubOf(clubId), cancellationToken));

    /// <summary>The Socials of a Club: its members see them, and so do its Social managers and its managers.</summary>
    public Task<ManagerAnswer> SocialViewerAsync(ClaimsPrincipal user, Guid clubId, CancellationToken cancellationToken)
    {
        var clubs = ClubOf(clubId);
        return AnswerAsync(user, clubs, userId => SeesSocialsAsync(userId, clubs, cancellationToken), null, cancellationToken);
    }

    /// <summary>
    /// One Social, or one <paramref name="week"/> of it, seen as its Club's Socials are, and hidden where it's invitation
    /// only and not for them.
    /// </summary>
    public Task<ManagerAnswer> SocialViewerOfSocialAsync(ClaimsPrincipal user, Guid socialId, DateOnly? week, CancellationToken cancellationToken)
    {
        // A Social they don't see has no Club, so the answer is the one for a Social that isn't there.
        var clubs = SeenSocials(user, db.Socials.Where(s => s.Id == socialId), week).Select(s => s.ClubId);
        return AnswerAsync(user, clubs, userId => SeesSocialsAsync(userId, clubs, cancellationToken), null, cancellationToken);
    }

    /// <summary>
    /// Those of these Socials their invitations let them see: every one that isn't invitation only, and one that is if
    /// they run it, or hold a Player, a member of its Club, invited to it. Asked about one <paramref name="week"/>, a
    /// Player of theirs on that week's list counts too: a manager can add anyone to a week's list, and Out is theirs to
    /// say (CONTEXT.md, RSVP), so that week shows them, and nothing else of the Social does. Whether they see a Club's
    /// Socials at all is the Club's (<see cref="SocialViewerAsync"/>): this is the one filter every read that lists or
    /// shows a Social goes through on top of it.
    /// </summary>
    public IQueryable<Social> SeenSocials(ClaimsPrincipal user, IQueryable<Social> socials, DateOnly? week = null)
    {
        if (user.IsInRole(SessionRoles.Admin))
        {
            return socials;
        }

        var userId = user.UserId();
        var managed = ManagedClubs(userId);
        var given = GivenSocials(userId);
        var theirs = ClubMembers.Active(db).Where(m => m.Player.UserId == userId);
        var onTheWeek = week is { } date ? db.SocialReplies.Where(r => r.Date == date) : db.SocialReplies.Where(_ => false);
        return socials.Where(s =>
            !s.InvitationOnly
            || managed.Contains(s.ClubId)
            || given.Any(m => m.SocialId == s.Id)
            || theirs.Any(m => m.ClubId == s.ClubId
                && (db.SocialInvitations.Any(i => i.SocialId == s.Id && i.PlayerId == m.PlayerId)
                    || onTheWeek.Any(r => r.SocialId == s.Id && r.PlayerId == m.PlayerId))));
    }

    /// <summary>A Club manager's role or a Social manager's creates Socials there.</summary>
    public Task<ManagerAnswer> SocialCreatorAsync(ClaimsPrincipal user, Guid clubId, CancellationToken cancellationToken)
    {
        var clubs = ClubOf(clubId);
        return AnswerAsync(
            user, clubs, userId => SocialRoles.AnyAsync(r => r.UserId == userId && clubs.Contains(r.ClubId), cancellationToken), null, cancellationToken);
    }

    /// <summary>Runs the Social: a manager of its Club, or a Social manager of the Club who was given it or created it.</summary>
    /// <remarks>One they don't see is hidden, as <see cref="SocialViewerOfSocialAsync"/> hides it.</remarks>
    public Task<ManagerAnswer> SocialManagerAsync(ClaimsPrincipal user, Guid socialId, CancellationToken cancellationToken) =>
        AnswerAsync(
            user,
            SeenSocials(user, db.Socials.Where(s => s.Id == socialId)).Select(s => s.ClubId),
            _ => RunsSocialAsync(user, socialId, cancellationToken),
            null,
            cancellationToken);

    /// <summary>Whether they run this Social: for a response that says so.</summary>
    public Task<bool> RunsSocialAsync(ClaimsPrincipal user, Guid socialId, CancellationToken cancellationToken) =>
        RememberedAsync(user, Runnable.Social, socialId, userId =>
        {
            var managed = ManagedClubs(userId);
            var given = GivenSocials(userId);
            return db.Socials.AnyAsync(
                s => s.Id == socialId && (managed.Contains(s.ClubId) || given.Any(m => m.SocialId == s.Id)), cancellationToken);
        });

    /// <summary>The Clubs' Socials they run: all of a Club's for its managers and Admins, and those given to a Social manager.</summary>
    public IQueryable<Social> SocialsRunIn(ClaimsPrincipal user, IReadOnlyCollection<Guid> clubIds)
    {
        var inClubs = db.Socials.Where(s => clubIds.Contains(s.ClubId));
        if (user.IsInRole(SessionRoles.Admin))
        {
            return inClubs;
        }

        var userId = user.UserId();
        var managed = ManagedClubs(userId);
        var given = GivenSocials(userId);
        return inClubs.Where(s =>
            managed.Contains(s.ClubId)
            || given.Any(m => m.SocialId == s.Id));
    }

    /// <summary>
    /// The Socials given to them, or that they created, that count: while they hold the Social manager role in the
    /// Social's Club. Taking the role takes what they run; giving it back gives it back.
    /// </summary>
    private IQueryable<SocialManager> GivenSocials(Guid userId) =>
        db.SocialManagers.Where(m => m.UserId == userId
            && db.ClubRoles.Any(r => r.UserId == userId && r.Kind == ClubRoleKind.SocialManager && r.ClubId == m.Social.ClubId));

    /// <summary>
    /// The Leagues given to them, or that they created, that count: while they hold a role that runs Leagues in the
    /// League's Club, the League manager role or a Club manager's, which covers it. Taking the role takes what
    /// they run; giving it back gives it back.
    /// </summary>
    private IQueryable<LeagueManager> GivenLeagues(Guid userId) =>
        db.LeagueManagers.Where(m => m.UserId == userId
            && LeagueRoles.Any(r => r.UserId == userId && r.ClubId == m.League.ClubId));

    /// <summary>A member of the Club, or anyone with a role that runs its Socials.</summary>
    private async Task<bool> SeesSocialsAsync(Guid userId, IQueryable<Guid> clubs, CancellationToken cancellationToken) =>
        await ClubMembers.Active(db).AnyAsync(m => m.Player.UserId == userId && clubs.Contains(m.ClubId), cancellationToken)
        || await SocialRoles.AnyAsync(r => r.UserId == userId && clubs.Contains(r.ClubId), cancellationToken);

    /// <summary>A manager of its Club, or a League manager given it, in one query.</summary>
    private Task<bool> RunsLeagueAsync(Guid userId, IQueryable<League> league, CancellationToken cancellationToken)
    {
        var managed = ManagedClubs(userId);
        var given = GivenLeagues(userId);
        return league.AnyAsync(l => managed.Contains(l.ClubId) || given.Any(m => m.LeagueId == l.Id), cancellationToken);
    }

    /// <summary>Whether they run it, read the first time this request asks. An Admin runs everything.</summary>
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

    /// <summary>
    /// The Clubs they have any standing in: a role there, of any kind (a Social manager's too). A League or a
    /// Social they're given counts only with the role, so gives none of its own.
    /// </summary>
    private IQueryable<Guid> StandingIn(Guid userId) =>
        db.ClubRoles.Where(r => r.UserId == userId).Select(r => r.ClubId);

    /// <summary>The roles that run Leagues: a Club manager's and a League manager's.</summary>
    private IQueryable<ClubRole> LeagueRoles =>
        db.ClubRoles.Where(r => r.Kind == ClubRoleKind.Manager || r.Kind == ClubRoleKind.LeagueManager);

    /// <summary>The roles that run Socials: a Club manager's and a Social manager's.</summary>
    private IQueryable<ClubRole> SocialRoles =>
        db.ClubRoles.Where(r => r.Kind == ClubRoleKind.Manager || r.Kind == ClubRoleKind.SocialManager);

    /// <summary>The Clubs they manage.</summary>
    private IQueryable<Guid> ManagedClubs(Guid userId) =>
        db.ClubRoles.Where(r => r.UserId == userId && r.Kind == ClubRoleKind.Manager).Select(r => r.ClubId);

    private Task<bool> RunsClubAsync(Guid userId, IQueryable<Guid> clubs, CancellationToken cancellationToken) =>
        ManagedClubs(userId).AnyAsync(id => clubs.Contains(id), cancellationToken);

    /// <summary>The User's Players in the League, who can see it when they aren't in its Club.</summary>
    private Func<Guid, IQueryable<Guid>> Participants(IQueryable<League> league) =>
        userId => db.LeagueParticipants.Where(p => league.Any(l => l.Id == p.LeagueId) && p.Player.UserId == userId).Select(p => p.PlayerId);

    /// <param name="clubs">The Club the thing is in: none if it isn't there.</param>
    /// <param name="allowed">Whether the User, by id, may do it.</param>
    /// <param name="theirs">The User's Players that let them see it when they aren't in its Club.</param>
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
