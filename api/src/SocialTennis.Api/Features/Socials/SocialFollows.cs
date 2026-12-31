using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Socials;

/// <summary>Both add to the context for the caller to save, under the Social's lock, for a member of its Club.</summary>
internal static class SocialFollows
{
    /// <summary>For an In, a Maybe or an invitation: someone who has unfollowed stays so.</summary>
    public static async Task FollowAsync(TennisDbContext db, Social social, Guid playerId, CancellationToken cancellationToken)
    {
        if (await db.SocialFollows.FindAsync([social.Id, playerId], cancellationToken) is null)
        {
            Add(db, social, playerId, following: true);
        }
    }

    public static async Task SetAsync(TennisDbContext db, Social social, Guid playerId, bool following, CancellationToken cancellationToken)
    {
        if (await db.SocialFollows.FindAsync([social.Id, playerId], cancellationToken) is { } follow)
        {
            follow.Following = following;
        }
        else
        {
            Add(db, social, playerId, following);
        }
    }

    private static void Add(TennisDbContext db, Social social, Guid playerId, bool following) =>
        db.SocialFollows.Add(new SocialFollow { SocialId = social.Id, PlayerId = playerId, ClubId = social.ClubId, Following = following });
}
