using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Data.Model;

public static class CoachingModel
{
    public static void Configure(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<CoachingSession>(session =>
        {
            session.Property(s => s.Name).HasMaxLength(CoachingSession.NameMaxLength);
            session.Property(s => s.Note).HasMaxLength(CoachingSession.NoteMaxLength);
            session.HasOne(s => s.Club).WithMany().OnDelete(DeleteBehavior.Cascade);
            session.ToTable(table =>
            {
                table.HasCheckConstraint("CK_CoachingSessions_Times", "\"StartTime\" < \"EndTime\"");
                table.HasCheckConstraint("CK_CoachingSessions_Places", "\"Places\" > 0");
                table.HasCheckConstraint("CK_CoachingSessions_Levels", Checks.LevelRange);
            });
        });

        modelBuilder.Entity<CoachingWeek>(week =>
        {
            week.HasKey(w => new { w.SessionId, w.Date });
            week.HasOne(w => w.Session).WithMany().OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<CoachingReply>(reply =>
        {
            reply.HasKey(r => new { r.SessionId, r.Date, r.PlayerId });
            reply.HasOne(r => r.Week).WithMany(w => w.Replies)
                .HasForeignKey(r => new { r.SessionId, r.Date })
                .OnDelete(DeleteBehavior.Cascade);
            // Leaving the Club, or deleting the account, frees the place.
            reply.HasOne(r => r.Membership).WithMany()
                .HasForeignKey(r => new { r.PlayerId, r.ClubId })
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<CoachingFollow>(follow =>
        {
            follow.HasKey(f => new { f.SessionId, f.PlayerId });
            follow.HasOne(f => f.Session).WithMany().OnDelete(DeleteBehavior.Cascade);
            follow.HasOne(f => f.Membership).WithMany()
                .HasForeignKey(f => new { f.PlayerId, f.ClubId })
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<Coach>(coach =>
        {
            coach.Property(c => c.Name).HasMaxLength(Coach.NameMaxLength);
            coach.Property(c => c.Email).HasMaxLength(EmailAddress.MaxLength);
            coach.Property(c => c.About).HasMaxLength(Coach.AboutMaxLength);
            coach.HasOne(c => c.Club).WithMany().OnDelete(DeleteBehavior.Cascade);
        });
    }
}
