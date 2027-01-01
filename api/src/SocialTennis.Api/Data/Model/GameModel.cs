using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Data.Model;

public static class GameModel
{
    public static void Configure(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Game>(game =>
        {
            game.HasAlternateKey(g => new { g.LeagueId, g.Id });
            game.HasOne(g => g.Stage).WithMany(s => s.Games)
                .HasForeignKey(g => new { g.LeagueId, g.StageId })
                .HasPrincipalKey(s => new { s.LeagueId, s.Id })
                .OnDelete(DeleteBehavior.Cascade);
            game.HasIndex(g => new { g.StageId, g.Division });
            // Kept, like who changed a Score.
            game.HasOne<User>().WithMany().HasForeignKey(g => g.VoidedByUserId).OnDelete(DeleteBehavior.Restrict);
            game.Property(g => g.Court).HasMaxLength(Game.CourtMaxLength);
            game.HasOne(g => g.DateSetBy).WithMany().HasForeignKey(g => g.DateSetById).OnDelete(DeleteBehavior.SetNull);
        });

        // A Team plays a Game once. A Side is one Team, or in Foursomes two
        // Players' Teams of one, so the key is the Team, not the Side.
        modelBuilder.Entity<GameSide>(side =>
        {
            side.HasKey(s => new { s.GameId, s.TeamId });
            side.HasIndex(s => new { s.GameId, s.Side });
            side.ToTable(table => table.HasCheckConstraint("CK_GameSides_Side", Checks.Side("Side")));
            side.HasOne(s => s.Game).WithMany(g => g.Sides)
                .HasForeignKey(s => new { s.LeagueId, s.GameId })
                .HasPrincipalKey(g => new { g.LeagueId, g.Id })
                .OnDelete(DeleteBehavior.Cascade);
            side.HasOne(s => s.Team).WithMany()
                .HasForeignKey(s => new { s.LeagueId, s.TeamId })
                .HasPrincipalKey(t => new { t.LeagueId, t.Id })
                .OnDelete(DeleteBehavior.NoAction);
        });

        // Substitutes: one per regular replaced in a Game, and a Player stands in once per Game. Kept in the
        // Game's League like its Sides, and gone with the Game: a Manager's move deletes a Team's unscored Games
        // in SQL, so the cascade is the database's. Players are never deleted, so their keys
        // restrict; who named one is cleared when their account goes (AccountDeletion), as for a Score.
        modelBuilder.Entity<GameSubstitute>(substitute =>
        {
            substitute.HasKey(s => new { s.GameId, s.ReplacedPlayerId });
            substitute.HasIndex(s => new { s.GameId, s.SubstitutePlayerId }).IsUnique();
            substitute.HasIndex(s => s.SubstitutePlayerId);
            substitute.HasOne(s => s.Game).WithMany()
                .HasForeignKey(s => new { s.LeagueId, s.GameId })
                .HasPrincipalKey(g => new { g.LeagueId, g.Id })
                .OnDelete(DeleteBehavior.Cascade);
            substitute.HasOne(s => s.ReplacedPlayer).WithMany().HasForeignKey(s => s.ReplacedPlayerId).OnDelete(DeleteBehavior.Restrict);
            substitute.HasOne(s => s.SubstitutePlayer).WithMany().HasForeignKey(s => s.SubstitutePlayerId).OnDelete(DeleteBehavior.Restrict);
            substitute.HasOne<Player>().WithMany().HasForeignKey(s => s.NamedByPlayerId).OnDelete(DeleteBehavior.Restrict);
            substitute.HasOne<User>().WithMany().HasForeignKey(s => s.NamedByUserId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<GamePlayed>(played =>
        {
            played.HasKey(p => new { p.GameId, p.PlayerId });
            played.HasIndex(p => p.PlayerId);
            played.ToTable(table => table.HasCheckConstraint("CK_GamesPlayed_Side", Checks.Side("Side")));
            played.HasOne(p => p.Game).WithMany()
                .HasForeignKey(p => new { p.LeagueId, p.GameId })
                .HasPrincipalKey(g => new { g.LeagueId, g.Id })
                .OnDelete(DeleteBehavior.Cascade);
            played.HasOne(p => p.Team).WithMany()
                .HasForeignKey(p => new { p.LeagueId, p.TeamId })
                .HasPrincipalKey(t => new { t.LeagueId, t.Id })
                .OnDelete(DeleteBehavior.NoAction);
            played.HasOne(p => p.Player).WithMany().HasForeignKey(p => p.PlayerId).OnDelete(DeleteBehavior.Restrict);
            played.HasOne(p => p.ReplacedPlayer).WithMany().HasForeignKey(p => p.ReplacedPlayerId).OnDelete(DeleteBehavior.Restrict);
        });

        // Scores: one per Game, keyed by it and kept in its League like
        // the Sides. Sets are a JSON column (EF Core docs, "Complex types",
        // collections need ToJson). Who entered or changed a Score is kept
        // (Restrict): removing a Player must deal with their Scores.
        modelBuilder.Entity<Score>(score =>
        {
            score.HasKey(s => s.GameId);
            score.HasOne(s => s.Game).WithOne(g => g.Score)
                .HasForeignKey<Score>(s => new { s.LeagueId, s.GameId })
                .HasPrincipalKey<Game>(g => new { g.LeagueId, g.Id })
                .OnDelete(DeleteBehavior.Cascade);
            score.ComplexCollection(s => s.Sets, sets => sets.ToJson());
            score.HasOne(s => s.SubmittedBy).WithMany().HasForeignKey(s => s.SubmittedById).OnDelete(DeleteBehavior.Restrict);
            score.HasOne<User>().WithMany().HasForeignKey(s => s.SubmittedByUserId).OnDelete(DeleteBehavior.Restrict);
            // Postgres's xmin, so no column to keep (ADR-0018; Npgsql docs, "Concurrency tokens").
            score.Property(s => s.Version).IsRowVersion();
            score.ToTable(table => table.HasCheckConstraint("CK_Scores_Winner", Checks.Side("Winner")));
        });

        modelBuilder.Entity<ScoreConfirmation>(confirmation =>
        {
            confirmation.HasKey(c => c.GameId);
            confirmation.HasOne(c => c.Score).WithOne(s => s.Confirmation)
                .HasForeignKey<ScoreConfirmation>(c => c.GameId)
                .OnDelete(DeleteBehavior.Cascade);
            confirmation.HasOne(c => c.AnsweredBy).WithMany().HasForeignKey(c => c.AnsweredById).OnDelete(DeleteBehavior.Restrict);
            confirmation.ComplexProperty(c => c.Proposed, proposed =>
            {
                proposed.ToJson();
                proposed.ComplexCollection(v => v.Sets);
            });
            confirmation.Property(c => c.Note).HasMaxLength(ScoreConfirmation.NoteMaxLength);
            confirmation.Property(c => c.Version).IsRowVersion();
            confirmation.ToTable(table => table.HasCheckConstraint("CK_ScoreConfirmations_AskedSide", Checks.Side("AskedSide")));
        });

        modelBuilder.Entity<ScoreChange>(change =>
        {
            change.HasOne(c => c.Game).WithMany()
                .HasForeignKey(c => new { c.LeagueId, c.GameId })
                .HasPrincipalKey(g => new { g.LeagueId, g.Id })
                .OnDelete(DeleteBehavior.Cascade);
            change.HasOne(c => c.ByUser).WithMany().HasForeignKey(c => c.ByUserId).OnDelete(DeleteBehavior.Restrict);
            change.HasOne(c => c.ByPlayer).WithMany().HasForeignKey(c => c.ByPlayerId).OnDelete(DeleteBehavior.Restrict);
            change.ComplexProperty(c => c.Before, before =>
            {
                before.ToJson();
                before.ComplexCollection(v => v.Sets);
            });
            change.ComplexProperty(c => c.After, after =>
            {
                after.ToJson();
                after.ComplexCollection(v => v.Sets);
            });
        });
    }
}
