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
/// An Admin deletes a User, for someone who asked to be forgotten
/// (ADR-0024): their Players become Former players, results intact, and the
/// User, their sessions and sign-in links go (<see cref="AccountDeletion"/>).
/// One already gone changes nothing.
/// </summary>
/// <remarks>
/// 409 for an Admin's own account, an Admin by configuration, and the last
/// Admin: the app must never be left with nobody able to act (ADR-0003).
/// </remarks>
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
            AccountDeletion.Outcome.OwnAccount => Refusals.Conflict(
                RefusalCode.OwnAccount, "You can't delete your own account.", "Another Admin can."),
            // Only the retention job asks for that check.
            AccountDeletion.Outcome.SignedInSince => throw new UnreachableException(),
            AccountDeletion.Outcome.AdminBySetting => Refusals.Conflict(
                RefusalCode.AdminBySetting,
                "This User can't be deleted.",
                "Their email is an Admin in the app's configuration. Change it where the app is deployed."),
            _ => Refusals.Conflict(RefusalCode.LastAdmin, "This User can't be deleted.", "They are the only Admin. Make someone else an Admin first."),
        };
    }
}
