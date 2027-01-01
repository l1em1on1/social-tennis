using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Accounts;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Clubs.Contracts;
using SocialTennis.Api.Features.Clubs.Queries;
using SocialTennis.Api.Membership;
using SocialTennis.Api.Validation;

namespace SocialTennis.Api.Features.Clubs;

/// <summary>Someone still asking to join is in <see cref="GetClub"/>.</summary>
public static class GetClubMembers
{
    public const int DefaultLimit = 50;
    public const int MaxLimit = 100;

    public static async Task<Results<Ok<GetClubMembersResponse>, NotFound, ValidationProblem>> HandleAsync(
        Guid clubId,
        TennisDbContext db,
        [FromQuery] string? q = null,
        [FromQuery] int? level = null,
        [FromQuery] bool noLevel = false,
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
        else if (noLevel && level is not null)
        {
            errors["level"] = ["Specify either level or noLevel."];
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

        var matching = Matching(db, clubId, q?.Trim(), level, noLevel, gender);
        // Distinguish a missing club from an empty page in the same read.
        if (await db.Clubs.Where(c => c.Id == clubId)
            .Select(c => (int?)matching.Count())
            .SingleOrDefaultAsync(cancellationToken) is not { } total)
        {
            return TypedResults.NotFound();
        }

        var signedIn = SignedInUsers.In(db);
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
                signedIn.Any(u => u.Id == m.Player.UserId),
                m.Player.Gender,
                m.Level,
                m.DoublesRating,
                m.SinglesRating,
                db.ClubRoles
                    .Where(r => r.ClubId == clubId && r.UserId == m.Player.UserId)
                    .OrderBy(r => r.Kind)
                    .Select(r => r.Kind)
                    .ToList()))
            .ToListAsync(cancellationToken);

        var active = ClubMembers.Active(db).Where(m => m.ClubId == clubId);
        var former = await GuestCredits.Places(db, clubId)
            .Where(p => p.CreditedPlayerId != null && !active.Any(m => m.PlayerId == p.CreditedPlayerId))
            .Select(p => new { Id = p.CreditedPlayerId!.Value, p.CreditedPlayer!.Name })
            .Distinct().OrderBy(p => p.Name).ThenBy(p => p.Id)
            .Select(p => new FormerGuestPlayer(p.Id, p.Name)).ToListAsync(cancellationToken);
        return TypedResults.Ok(new GetClubMembersResponse(members, new PageInfo(total, offset, limit), former));
    }

    private static IQueryable<ClubMembership> Matching(
        TennisDbContext db,
        Guid clubId,
        string? search,
        int? level,
        bool noLevel,
        PlayerGender? gender)
    {
        var members = ClubMembers.Active(db).Where(m => m.ClubId == clubId);
        if (!string.IsNullOrEmpty(search))
        {
            var pattern = LikePattern.Containing(search);
            members = members.Where(m => EF.Functions.ILike(m.Player.Name, pattern, LikePattern.Escape));
        }
        if (noLevel || level is not null)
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
