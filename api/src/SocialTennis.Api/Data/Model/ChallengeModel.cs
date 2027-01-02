using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Data.Model;

public static class ChallengeModel
{
    public static void Configure(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Challenge>(challenge =>
        {
            challenge.Property(c => c.Court).HasMaxLength(Game.CourtMaxLength);
            challenge.ComplexProperty(c => c.ScoreFormat);
            challenge.HasOne(c => c.Club).WithMany().OnDelete(DeleteBehavior.Cascade);
            challenge.HasOne(c => c.CreatedBy).WithMany().HasForeignKey(c => c.CreatedById).OnDelete(DeleteBehavior.Cascade);
            challenge.HasOne(c => c.EndedBy).WithMany().HasForeignKey(c => c.EndedById).OnDelete(DeleteBehavior.SetNull);
            challenge.ToTable(table =>
                table.HasCheckConstraint("CK_Challenges_Ending", "(\"Ending\" IS NULL) = (\"EndedAt\" IS NULL)"));
        });

        modelBuilder.Entity<ChallengePlayer>(player =>
        {
            player.HasKey(p => new { p.ChallengeId, p.PlayerId });
            player.HasOne(p => p.Challenge).WithMany(c => c.Players).OnDelete(DeleteBehavior.Cascade);
            player.HasOne(p => p.Player).WithMany().OnDelete(DeleteBehavior.Cascade);
            player.ToTable(table => table.HasCheckConstraint("CK_ChallengePlayers_Side", "\"Side\" IN (1, 2)"));
        });
    }
}
