using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Data.Model;

public static class PastResultsModel
{
    public static void Configure(ModelBuilder modelBuilder)
    {
        // Each destination for past results: one saved, which the nightly run counts, and one preview, at most, each. The lock that
        // replaces them keeps it so (PastResultsLock); these indexes say it.
        modelBuilder.Entity<PastResultsUpload>(upload =>
        {
            upload.HasOne(u => u.Club).WithMany().OnDelete(DeleteBehavior.Cascade);
            upload.HasOne<Social>().WithMany().HasForeignKey(u => u.SocialId).OnDelete(DeleteBehavior.Cascade);
            upload.HasIndex(u => u.SocialId, "IX_PastResultsUploads_SocialId_Saved").IsUnique().HasFilter("\"SavedAt\" IS NOT NULL");
            upload.HasIndex(u => u.SocialId, "IX_PastResultsUploads_SocialId_Preview").IsUnique().HasFilter("\"SavedAt\" IS NULL");
            upload.HasIndex(u => u.ClubId, "IX_PastResultsUploads_ClubId_Saved").IsUnique().HasFilter("\"SocialId\" IS NULL AND \"SavedAt\" IS NOT NULL");
            upload.HasIndex(u => u.ClubId, "IX_PastResultsUploads_ClubId_Preview").IsUnique().HasFilter("\"SocialId\" IS NULL AND \"SavedAt\" IS NULL");
        });

        // A list of names is Postgres's text[] (Npgsql docs, "Arrays").
        modelBuilder.Entity<PastResult>(result =>
        {
            result.HasKey(r => new { r.UploadId, r.Sheet, r.Row });
            result.HasOne<PastResultsUpload>().WithMany(u => u.Results).HasForeignKey(r => r.UploadId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<PastResultRefusal>(refusal =>
        {
            refusal.HasKey(r => new { r.UploadId, r.Sheet, r.Row });
            refusal.HasOne<PastResultsUpload>().WithMany(u => u.Refusals).HasForeignKey(r => r.UploadId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<PastResultPlayer>(bound =>
        {
            bound.HasKey(b => new { b.UploadId, b.Name });
            bound.Property(b => b.Name).HasMaxLength(Player.NameMaxLength);
            bound.HasOne<PastResultsUpload>().WithMany(u => u.Players).HasForeignKey(b => b.UploadId).OnDelete(DeleteBehavior.Cascade);
            bound.HasOne<Player>().WithMany().HasForeignKey(b => b.PlayerId).OnDelete(DeleteBehavior.Cascade);
        });
    }
}
