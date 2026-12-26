using Microsoft.AspNetCore.Http.HttpResults;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.Clubs.Contracts;

namespace SocialTennis.Api.Features.Clubs;

/// <summary>A fresh deployment has no Club until an Admin creates one.</summary>
public static class CreateClub
{
    public static async Task<Created<CreateClubResponse>> HandleAsync(
        CreateClubRequest request,
        TennisDbContext db,
        CancellationToken cancellationToken)
    {
        var club = new Club { Id = Guid.NewGuid(), Name = request.Name.Trim() };
        db.Clubs.Add(club);
        await db.SaveChangesAsync(cancellationToken);

        return TypedResults.Created($"/clubs/{club.Id}", new CreateClubResponse(club.Id, club.Name));
    }
}
