using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Accounts;

/// <summary>The Users who have ever signed in, for the lists that show who hasn't yet.</summary>
public static class SignedInUsers
{
    /// <summary>
    /// By <see cref="User.LastSignedInAt"/>, or a session for one who hasn't signed in since that was added:
    /// sessions on their own forget, as the nightly purge deletes ended ones.
    /// </summary>
    public static IQueryable<User> In(TennisDbContext db) =>
        db.Users.Where(u => u.LastSignedInAt != null || db.SessionTokens.Any(s => s.UserId == u.Id));
}
