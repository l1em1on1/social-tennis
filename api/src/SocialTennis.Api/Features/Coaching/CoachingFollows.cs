using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.Coaching;

/// <summary>Both add to the context for the caller to save, under the session's lock, for a member of its Club.</summary>
internal static class CoachingFollows
{
    /// <summary>For an In or a Maybe: someone who has unfollowed stays so.</summary>
    public static async Task FollowAsync(TennisDbContext db, CoachingSession session, Guid playerId, CancellationToken cancellationToken)
    {
        if (await db.CoachingFollows.FindAsync([session.Id, playerId], cancellationToken) is null)
        {
            Add(db, session, playerId, following: true);
        }
    }

    public static async Task SetAsync(TennisDbContext db, CoachingSession session, Guid playerId, bool following, CancellationToken cancellationToken)
    {
        if (await db.CoachingFollows.FindAsync([session.Id, playerId], cancellationToken) is { } follow)
        {
            follow.Following = following;
        }
        else
        {
            Add(db, session, playerId, following);
        }
    }

    private static void Add(TennisDbContext db, CoachingSession session, Guid playerId, bool following) =>
        db.CoachingFollows.Add(new CoachingFollow { SessionId = session.Id, PlayerId = playerId, ClubId = session.ClubId, Following = following });
}
