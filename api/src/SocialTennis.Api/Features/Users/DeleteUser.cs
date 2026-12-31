using System.Diagnostics;
using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.Extensions.Options;
using SocialTennis.Api.Accounts;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Contracts;
using SocialTennis.Api.Data;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Notifications;

namespace SocialTennis.Api.Features.Users;

/// <summary>
/// 409 for an Admin's own account, an Admin by configuration, and the last Admin: the app must never be left with
/// nobody able to act (ADR-0003, ADR-0024).
/// </summary>
public static class DeleteUser
{
    public static async Task<Results<NoContent, ProblemHttpResult>> HandleAsync(
        Guid userId,
        ClaimsPrincipal user,
        TennisDbContext db,
        IOptions<AuthOptions> authOptions,
        Notifier notifier,
        TimeProvider clock,
        CancellationToken cancellationToken)
    {
        var outcome = await AccountDeletion.DeleteAsync(
            db, authOptions.Value, notifier, userId, user.UserId(), clock.GetUtcNow(), lastSignedInBefore: null, cancellationToken);
        return outcome switch
        {
            AccountDeletion.Outcome.Deleted or AccountDeletion.Outcome.NotFound => TypedResults.NoContent(),
            AccountDeletion.Outcome.OwnAccount => Refusals.Conflict(RefusalCode.OwnAccount, "The User is the caller."),
            // Only the retention job asks for that check.
            AccountDeletion.Outcome.SignedInSince => throw new UnreachableException(),
            AccountDeletion.Outcome.AdminBySetting => Refusals.Conflict(
                RefusalCode.AdminBySetting, "The User can't be deleted.", "Their email is an Admin in the app's configuration."),
            _ => Refusals.Conflict(RefusalCode.LastAdmin, "The User can't be deleted.", "They are the only Admin."),
        };
    }
}
