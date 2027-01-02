using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Data.Model;

public static class NotificationModel
{
    public static void Configure(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<UserNotification>(notification =>
        {
            // One per User for each thing: InAppChannel's upsert relies on it. It also finds a User's own.
            // Nulls count as equal (Npgsql, "Treating nulls as non-distinct"): a Game's has no invitation, and the reverse.
            notification.HasIndex(n => new { n.UserId, n.GameId, n.SocialId, n.PlayerId, n.WeekDate, n.ClubId, n.TakenOffPlayerId, n.LeagueId, n.CoachingSessionId, n.ChallengeId }).IsUnique().AreNullsDistinct(false);
            // Holds nothing to a rule of its own. The upsert of the version before Challenges names these columns, and that
            // version still runs for a moment on this schema (docs/architecture.md, "Release flow"). A later release drops it,
            // with the "UpdateSameNotification" trigger its migration adds.
            notification.HasIndex(n => new { n.UserId, n.GameId, n.SocialId, n.PlayerId, n.WeekDate, n.ClubId, n.TakenOffPlayerId, n.LeagueId, n.CoachingSessionId }).IsUnique();
            // The version before it came writes none, and still runs for a moment on this schema.
            notification.Property(n => n.Opening).HasDefaultValue(false);
            notification.HasOne(n => n.User).WithMany().OnDelete(DeleteBehavior.Cascade);
            notification.HasOne(n => n.Game).WithMany().HasForeignKey(n => n.GameId).OnDelete(DeleteBehavior.Cascade);
            notification.HasOne(n => n.Invitation).WithMany().HasForeignKey(n => new { n.SocialId, n.PlayerId }).OnDelete(DeleteBehavior.Cascade);
            notification.HasOne(n => n.Membership).WithMany().HasForeignKey(n => new { n.PlayerId, n.ClubId }).OnDelete(DeleteBehavior.Cascade);
            // A membership declined has gone, so only its Club is left to go with.
            notification.HasOne(n => n.Club).WithMany().HasForeignKey(n => n.ClubId).OnDelete(DeleteBehavior.Cascade);
            notification.HasOne(n => n.League).WithMany().HasForeignKey(n => n.LeagueId).OnDelete(DeleteBehavior.Cascade);
            notification.HasOne(n => n.CoachingWeek).WithMany().HasForeignKey(n => new { n.CoachingSessionId, n.WeekDate }).OnDelete(DeleteBehavior.Cascade);
            notification.HasOne(n => n.Challenge).WithMany().HasForeignKey(n => n.ChallengeId).OnDelete(DeleteBehavior.Cascade);
            notification.HasOne(n => n.Week).WithMany().HasForeignKey(n => new { n.SocialId, n.WeekDate }).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<PushDevice>(device =>
        {
            device.Property(d => d.Endpoint).HasMaxLength(PushDevice.MaxEndpointLength);
            // A device is one User's: SetPushDevice's upsert relies on it.
            device.HasIndex(d => d.Endpoint).IsUnique();
            device.HasOne(d => d.User).WithMany().OnDelete(DeleteBehavior.Cascade);
            // Signing out deletes the device itself; an expired session's clean-up leaves it on.
            device.HasOne(d => d.SessionToken).WithMany().OnDelete(DeleteBehavior.SetNull);
        });
    }
}
