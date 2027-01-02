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
            player.ToTable(table => table.HasCheckConstraint("CK_ChallengePlayers_Side", Checks.Side("Side")));
        });

        modelBuilder.Entity<ChallengeScore>(score =>
        {
            score.HasKey(s => s.ChallengeId);
            score.HasOne(s => s.Challenge).WithOne(c => c.Score).HasForeignKey<ChallengeScore>(s => s.ChallengeId).OnDelete(DeleteBehavior.Cascade);
            // A JSON column, as a League Game's Sets are.
            score.ComplexCollection(s => s.Sets, sets => sets.ToJson());
            score.HasOne(s => s.EnteredBy).WithMany().HasForeignKey(s => s.EnteredById).OnDelete(DeleteBehavior.SetNull);
            score.Property(s => s.Version).IsRowVersion();
            score.Ignore(s => s.AskedSide);
            score.ToTable(table =>
            {
                table.HasCheckConstraint("CK_ChallengeScores_Winner", Checks.Side("Winner"));
                table.HasCheckConstraint("CK_ChallengeScores_EnteredSide", Checks.Side("EnteredSide"));
            });
        });
    }
}
