using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Clubs.Contracts;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.Clubs;

/// <summary>
/// A Club's members, for its managers: by name, one page at a time, optionally
/// searched by name and limited to a Level or a Gender. Someone still asking
/// to join is the Club's (<see cref="GetClub"/>).
/// </summary>
public static class GetClubMembers
{
    public const int DefaultLimit = 50;
    public const int MaxLimit = 100;

    /// <param name="q">Part of a Player's name, any case. Empty: everyone.</param>
    /// <param name="level">Only members of this Level in the Club.</param>
    /// <param name="gender">Only members of this Gender.</param>
    /// <param name="offset">How many matching members to skip.</param>
    /// <param name="limit">How many to return, 1 to <see cref="MaxLimit"/>.</param>
    public static async Task<Results<Ok<GetClubMembersResponse>, NotFound, ValidationProblem>> HandleAsync(
        Guid clubId,
        TennisDbContext db,
        [FromQuery] string? q = null,
        [FromQuery] int? level = null,
        [FromQuery] PlayerGender? gender = null,
        [FromQuery] int offset = 0,
        [FromQuery] int limit = DefaultLimit,
        CancellationToken cancellationToken = default)
    {
        var errors = new Dictionary<string, string[]>();
        errors.CheckSearch(q, Player.NameMaxLength);
        errors.CheckPage(offset, limit, MaxLimit);
        if (level is < Player.MinLevel or > Player.MaxLevel)
        {
            errors["level"] = [$"The level is from {Player.MinLevel} to {Player.MaxLevel}."];
        }
        // Any number binds to an enum, whether or not it's one of its values.
        if (gender is { } asked && !Enum.IsDefined(asked))
        {
            errors["gender"] = [$"The gender is {string.Join(" or ", Enum.GetNames<PlayerGender>())}."];
        }
        if (errors.Count > 0)
        {
            return TypedResults.ValidationProblem(errors);
        }

        if (!await db.Clubs.AnyAsync(c => c.Id == clubId, cancellationToken))
        {
            return TypedResults.NotFound();
        }

        var matching = Matching(db, clubId, q?.Trim(), level, gender);
        var total = await matching.CountAsync(cancellationToken);
        // By name, with a login's Players together, where the first of them comes: a parent and their children are a family.
        var members = await matching
            .OrderBy(m => matching.Where(held => held.Player.UserId == m.Player.UserId).Min(held => held.Player.Name))
            .ThenBy(m => m.Player.UserId)
            .ThenBy(m => m.Player.Name)
            .ThenBy(m => m.PlayerId)
            .Skip(offset)
            .Take(limit)
            .Select(m => new ClubMember(
                m.PlayerId,
                m.Player.UserId!.Value,
                m.Player.Name,
                // Held by a User: a Former player is a member of no Club.
                m.Player.User!.Email,
                // The sessions are for a User who hasn't signed in since LastSignedInAt was added:
                // on their own they forget, as the nightly purge deletes ended ones.
                m.Player.User!.LastSignedInAt != null || db.SessionTokens.Any(s => s.UserId == m.Player.UserId),
                m.Player.Gender,
                m.Level,
                m.Rating,
                m.WorkedOutRating,
                db.ClubRoles
                    .Where(r => r.ClubId == clubId && r.UserId == m.Player.UserId)
                    .OrderBy(r => r.Kind)
                    .Select(r => r.Kind)
                    .ToList()))
            .ToListAsync(cancellationToken);

        return TypedResults.Ok(new GetClubMembersResponse(members, new PageInfo(total, offset, limit)));
    }

    private static IQueryable<ClubMembership> Matching(
        TennisDbContext db,
        Guid clubId,
        string? search,
        int? level,
        PlayerGender? gender)
    {
        var members = db.ClubMemberships.Where(m => m.ClubId == clubId && m.Status == ClubMembershipStatus.Active);
        if (!string.IsNullOrEmpty(search))
        {
            var pattern = LikePattern.Containing(search);
            members = members.Where(m => EF.Functions.ILike(m.Player.Name, pattern, LikePattern.Escape));
        }
        if (level is not null)
        {
            members = members.Where(m => m.Level == level);
        }
        if (gender is not null)
        {
            members = members.Where(m => m.Player.Gender == gender);
        }
        return members;
    }
}
