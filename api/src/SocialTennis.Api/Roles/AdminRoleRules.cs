using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using SocialTennis.Api.Data;

namespace SocialTennis.Api.Roles;

/// <summary>The app must never be left with nobody able to act.</summary>
public static class AdminRoleRules
{
    public enum Refusal
    {
        None,

        /// <summary>Only a deployment can change that.</summary>
        AdminBySetting,

        /// <summary>No address is configured to fall back on.</summary>
        LastAdmin,
    }

    public static Refusal CanRemoveAdmin(bool isAdminBySetting, bool anyAdminBySetting, int otherGrantedAdmins)
    {
        if (isAdminBySetting)
        {
            return Refusal.AdminBySetting;
        }

        // A configured address can always sign in and be an Admin, so with one
        // listed the app can't become admin-less whoever is demoted.
        return anyAdminBySetting || otherGrantedAdmins > 0 ? Refusal.None : Refusal.LastAdmin;
    }

    /// <summary>
    /// Opens a transaction holding the one lock every role change takes, so two
    /// Admins demoting each other at the same moment can't both pass the
    /// last-Admin check.
    /// </summary>
    public static Task<IDbContextTransaction> LockRolesAsync(TennisDbContext db, CancellationToken cancellationToken) =>
        AdvisoryLocks.BeginAsync(db, AdvisoryLock.AdminRole, cancellationToken);

    public static Task TakeRolesLockAsync(TennisDbContext db, CancellationToken cancellationToken) =>
        AdvisoryLocks.TakeAsync(db, AdvisoryLock.AdminRole, cancellationToken);
}
