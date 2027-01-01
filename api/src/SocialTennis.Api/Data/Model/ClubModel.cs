using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Data.Model;

public static class ClubModel
{
    public static void Configure(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Club>(club =>
        {
            club.Property(c => c.Name).HasMaxLength(Club.NameMaxLength);
            club.Property(c => c.TimeZone).HasMaxLength(64);
            // A link names one Club. Postgres lets any number of Clubs have none.
            club.Property(c => c.JoinCode).HasMaxLength(Club.JoinCodeLength);
            club.HasIndex(c => c.JoinCode).IsUnique();
        });

        // A Club's courts: never deleted, so past weeks still show them, but gone with the Club, as their closures are
        // with them. Two can't share a number. A Social's picks are ids in an array of its own (Social.CourtIds), checked
        // against the Club's on write.
        modelBuilder.Entity<Court>(court =>
        {
            court.HasOne(c => c.Club).WithMany().OnDelete(DeleteBehavior.Cascade);
            court.HasIndex(c => new { c.ClubId, c.Number }).IsUnique();
            court.ToTable(table => table.HasCheckConstraint(
                "CK_Courts_Number", $"\"Number\" BETWEEN {Court.MinNumber} AND {Court.MaxNumber}"));
            court.HasMany(c => c.Closures).WithOne().HasForeignKey(c => c.CourtId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<CourtClosure>(closure => closure.ToTable(table => table.HasCheckConstraint(
            "CK_CourtClosures_Days", "\"LastDay\" IS NULL OR \"LastDay\" >= \"FirstDay\"")));

        modelBuilder.Entity<ClubMembership>(membership =>
        {
            membership.HasKey(m => new { m.PlayerId, m.ClubId });
            membership.HasOne(m => m.Player).WithMany(p => p.Memberships).OnDelete(DeleteBehavior.Cascade);
            membership.HasOne(m => m.Club).WithMany().OnDelete(DeleteBehavior.Cascade);
            membership.ToTable(table => table.HasCheckConstraint("CK_ClubMemberships_Level", Checks.Level("Level")));
            // The columns from when a Player had one Rating: the version before reads them during a release.
            membership.Property(m => m.DoublesRating).HasColumnName("WorkedOutRating");
            membership.Property(m => m.DoublesResults).HasColumnName("RatingResults");
            membership.Property(m => m.DoublesLastRatedOn).HasColumnName("LastRatedOn");
        });

        // A Level's changes are the membership's, as the Level is: gone with it, so a Player who leaves and comes back
        // starts with none.
        modelBuilder.Entity<LevelChange>(change =>
        {
            change.HasOne(c => c.Membership).WithMany()
                .HasForeignKey(c => new { c.PlayerId, c.ClubId })
                .OnDelete(DeleteBehavior.Cascade);
            // The nightly run reads a Club's changes in the order they were made (WorkOutRatingsJob).
            change.HasIndex(c => new { c.ClubId, c.ChangedAt });
            change.ToTable(table => table.HasCheckConstraint("CK_LevelChanges_Level", Checks.Level("Level")));
        });

        modelBuilder.Entity<ClubInvite>(invite =>
        {
            invite.Property(i => i.Email).HasMaxLength(320);
            invite.HasIndex(i => new { i.ClubId, i.Email }).IsUnique();
            invite.HasIndex(i => i.Email);
            invite.HasOne(i => i.Club).WithMany().OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<ClubRole>(role =>
        {
            // One of each kind: all but a Club manager's can be held together.
            role.HasKey(r => new { r.ClubId, r.UserId, r.Kind });
            // Every request of a manager's looks up their Clubs.
            role.HasIndex(r => r.UserId);
            role.HasOne(r => r.Club).WithMany().OnDelete(DeleteBehavior.Cascade);
            role.HasOne(r => r.User).WithMany().OnDelete(DeleteBehavior.Cascade);
        });
    }
}
