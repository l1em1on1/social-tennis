using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Users.Contracts;
using SocialTennis.Api.Roles;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.Users;

/// <summary>
/// Users with their roles and Players, for an Admin granting roles: those who
/// haven't signed in yet, then Club managers and Admins, then everyone else, each
/// by name. Optionally searched by email or Player name and limited to a Club,
/// one page at a time, since all of them in one response grows with the Club
/// until the Admin page is too slow to use.
/// </summary>
public static class GetUsers
{
    public const int DefaultLimit = 50;
    public const int MaxLimit = 100;

    /// <summary>The longest an email or a Player's name can be.</summary>
    public const int MaxSearchLength = 320;

    /// <summary>
    /// Sorts "adam" before "Zoe". Named, since a database's own collation varies: in the Alpine image, capitals come first.
    /// </summary>
    private const string AnyCase = "und-x-icu";

    /// <param name="q">Part of an email or of a Player's name, any case. Empty: everyone.</param>
    /// <param name="offset">How many matching Users to skip.</param>
    /// <param name="limit">How many to return, 1 to <see cref="MaxLimit"/>.</param>
    /// <param name="clubId">
    /// Only Users of this Club: with a Player in it or asking to be, or a role there, which a League of its
    /// they run comes with. One that isn't there matches nobody.
    /// </param>
    /// <param name="includeMembers">
    /// False leaves out everyone else: those who have signed in, and are neither a Club manager nor an Admin.
    /// </param>
    public static async Task<Results<Ok<GetUsersResponse>, ValidationProblem>> HandleAsync(
        TennisDbContext db,
        IOptions<AuthOptions> authOptions,
        [FromQuery] string? q = null,
        [FromQuery] int offset = 0,
        [FromQuery] int limit = DefaultLimit,
        [FromQuery] Guid? clubId = null,
        [FromQuery] bool includeMembers = true,
        CancellationToken cancellationToken = default)
    {
        var errors = new Dictionary<string, string[]>();
        errors.CheckPage(offset, limit, MaxLimit);
        errors.CheckSearch(q, MaxSearchLength);
        if (errors.Count > 0)
        {
            return TypedResults.ValidationProblem(errors);
        }

        var matching = db.Users.AsQueryable();
        var search = q?.Trim();
        if (!string.IsNullOrEmpty(search))
        {
            var pattern = LikePattern.Containing(search);
            matching = matching.Where(u =>
                EF.Functions.ILike(u.Email, pattern, LikePattern.Escape)
                || db.Players.Any(p => p.UserId == u.Id && EF.Functions.ILike(p.Name, pattern, LikePattern.Escape)));
        }

        if (clubId is { } club)
        {
            matching = matching.Where(u =>
                db.ClubMemberships.Any(m => m.ClubId == club && m.Player.UserId == u.Id)
                || db.ClubRoles.Any(r => r.ClubId == club && r.UserId == u.Id));
        }

        var auth = authOptions.Value;
        var adminEmails = auth.ConfiguredAdminEmails;
        var listed = matching.Select(u => new
        {
            User = u,
            // The sessions, as in GetClubMembers: for a User who hasn't signed in since LastSignedInAt was added.
            SignedIn = u.LastSignedInAt != null || db.SessionTokens.Any(s => s.UserId == u.Id),
            Manages = (u.Roles & UserRoles.Admin) == UserRoles.Admin
                || adminEmails.Contains(u.Email)
                || db.ClubRoles.Any(r => r.UserId == u.Id && r.Kind == ClubRoleKind.Manager),
            // The first of the Players the row names, in the same order.
            Name = db.Players.Where(p => p.UserId == u.Id).OrderBy(p => p.CreatedAt).Select(p => p.Name).FirstOrDefault() ?? u.Email,
        });
        if (!includeMembers)
        {
            listed = listed.Where(row => !row.SignedIn || row.Manages);
        }

        var total = await listed.CountAsync(cancellationToken);
        // A search that is someone's whole email puts them first, so an exact
        // address is never pushed off the page by Users whose addresses merely
        // contain it. Emails are stored lower-case.
        var exactEmail = search?.ToLowerInvariant();
        var rows = await listed
            .OrderByDescending(row => row.User.Email == exactEmail)
            .ThenBy(row => row.SignedIn)
            .ThenByDescending(row => row.Manages)
            .ThenBy(row => EF.Functions.Collate(row.Name, AnyCase))
            .ThenBy(row => row.User.Id)
            .Skip(offset)
            .Take(limit)
            .Select(row => new
            {
                row.User.Id,
                row.User.Email,
                row.User.Roles,
                row.SignedIn,
                Clubs = db.ClubRoles
                    .Where(r => r.UserId == row.User.Id)
                    .OrderBy(r => r.Club.Name)
                    .ThenBy(r => r.ClubId)
                    // A League manager can be a Social manager there too: one entry each.
                    .ThenBy(r => r.Kind)
                    .Select(r => new UserClubRole(r.ClubId, r.Club.Name, r.Kind))
                    .ToList(),
                Players = db.Players
                    .Where(p => p.UserId == row.User.Id)
                    .OrderBy(p => p.CreatedAt)
                    .Select(p => new UserPlayer(p.Id, p.Name))
                    .ToList(),
            })
            // Two sibling collections, but paged: one query (docs/agents/api-endpoints.md, "Queries"). Each is a
            // handful of rows a User.
            .AsSingleQuery()
            .ToListAsync(cancellationToken);

        // Across every User, not just this page: whether an Admin is the last
        // one doesn't depend on what the Admin page is showing.
        var grantedAdmins = await db.Users.CountAsync(u => (u.Roles & UserRoles.Admin) == UserRoles.Admin, cancellationToken);
        var users = rows
            .Select(u =>
            {
                var granted = u.Roles.HasFlag(UserRoles.Admin);
                var bySetting = auth.IsAdminEmail(u.Email);
                var refusal = AdminRoleRules.CanRemoveAdmin(bySetting, auth.HasAdminEmails, grantedAdmins - (granted ? 1 : 0));
                return new UserSummary(
                    u.Id,
                    u.Email,
                    u.Clubs,
                    Admin: granted || bySetting,
                    AdminBySetting: bySetting,
                    LastAdmin: granted && refusal == AdminRoleRules.Refusal.LastAdmin,
                    u.SignedIn,
                    u.Players);
            })
            .ToList();

        return TypedResults.Ok(new GetUsersResponse(users, new PageInfo(total, offset, limit)));
    }
}
