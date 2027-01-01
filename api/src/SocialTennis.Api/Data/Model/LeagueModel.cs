using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Data.Model;

public static class LeagueModel
{
    public static void Configure(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<LeagueManager>(manager =>
        {
            manager.HasKey(m => new { m.LeagueId, m.UserId });
            // Every request of a manager's looks up their Leagues.
            manager.HasIndex(m => m.UserId);
            manager.HasOne(m => m.League).WithMany().OnDelete(DeleteBehavior.Cascade);
            manager.HasOne(m => m.User).WithMany().OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<League>(league =>
        {
            league.Property(l => l.Name).HasMaxLength(League.NameMaxLength);
            // Complex types: columns on the Leagues row, not tables of their own
            // (EF Core docs, "Complex types", table splitting).
            league.ComplexProperty(l => l.StageLength);
            league.ComplexProperty(l => l.ScoreFormat);
            // In the database, since the API before this column adds rows without it during a release.
            league.Property(l => l.ConfirmScores).HasDefaultValue(false);
            league.HasIndex(l => l.ClubId);
            league.HasOne(l => l.Club).WithMany().OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<LeagueParticipant>(participant =>
        {
            participant.HasKey(p => new { p.LeagueId, p.PlayerId });
            participant.HasOne(p => p.League).WithMany(l => l.Participants).OnDelete(DeleteBehavior.Cascade);
            participant.HasOne(p => p.Player).WithMany().OnDelete(DeleteBehavior.Cascade);
            // Through the League's id too, so a participant's Team is always of
            // their own League. A null TeamId makes the whole key null (EF Core
            // docs, "composite foreign key"): an unpaired Player. No cascade:
            // breaking a Team up clears its members' TeamId first (LeagueTeams).
            participant.HasOne(p => p.Team).WithMany(t => t.Members)
                .HasForeignKey(p => new { p.LeagueId, p.TeamId })
                .HasPrincipalKey(t => new { t.LeagueId, t.Id })
                .OnDelete(DeleteBehavior.NoAction);
        });

        modelBuilder.Entity<LeagueJoinRequest>(request =>
        {
            // One per Player and League, decided or not: a second ask is refused.
            request.HasKey(r => new { r.LeagueId, r.PlayerId });
            request.HasOne(r => r.League).WithMany(l => l.JoinRequests).OnDelete(DeleteBehavior.Cascade);
            request.HasOne(r => r.Player).WithMany().HasForeignKey(r => r.PlayerId).OnDelete(DeleteBehavior.Cascade);
            request.HasOne(r => r.Partner).WithMany().HasForeignKey(r => r.PartnerId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<Team>(team =>
        {
            team.HasOne(t => t.League).WithMany(l => l.Teams).OnDelete(DeleteBehavior.Cascade);
        });

        // The ladder. A Stage's places, Games and Sides (GameModel) each carry their League's id, so composite keys keep
        // them, and the Teams they name, in one League. A Team on a ladder or in a Game can't be deleted (NoAction): the
        // handlers refuse first (LeagueLadder).
        modelBuilder.Entity<Stage>(stage =>
        {
            stage.HasOne(s => s.League).WithMany(l => l.Stages).OnDelete(DeleteBehavior.Cascade);
            stage.HasAlternateKey(s => new { s.LeagueId, s.Id });
            // One Stage of each number: a second start can't open another Stage 1.
            stage.HasIndex(s => new { s.LeagueId, s.Number }).IsUnique();
        });

        modelBuilder.Entity<LadderPlace>(place =>
        {
            place.HasKey(p => new { p.StageId, p.Position });
            place.HasIndex(p => new { p.StageId, p.TeamId }).IsUnique();
            place.HasOne(p => p.Stage).WithMany(s => s.Places)
                .HasForeignKey(p => new { p.LeagueId, p.StageId })
                .HasPrincipalKey(s => new { s.LeagueId, s.Id })
                .OnDelete(DeleteBehavior.Cascade);
            place.HasOne(p => p.Team).WithMany()
                .HasForeignKey(p => new { p.LeagueId, p.TeamId })
                .HasPrincipalKey(t => new { t.LeagueId, t.Id })
                .OnDelete(DeleteBehavior.NoAction);
        });

        // Leaving a running League: one request waits per Team at most, held by a partial unique index.
        // Who asked stays (their Player is kept as Former player); who decided goes with their account.
        modelBuilder.Entity<WithdrawalRequest>(request =>
        {
            request.HasOne(r => r.Team).WithMany().HasForeignKey(r => r.TeamId).OnDelete(DeleteBehavior.Cascade);
            request.HasOne(r => r.Player).WithMany().HasForeignKey(r => r.PlayerId).OnDelete(DeleteBehavior.Cascade);
            request.HasOne<User>().WithMany().HasForeignKey(r => r.DecidedByUserId).OnDelete(DeleteBehavior.SetNull);
            request.HasIndex(r => r.TeamId).IsUnique().HasFilter($"\"Status\" = {(int)WithdrawalStatus.Pending}");
            // The partial index above answers only for a request that waits: this one for a Team's others.
            request.HasIndex(r => new { r.TeamId, r.Status });
            request.HasIndex(r => r.LeagueId);
        });

        // The days a Player is free in a Stage: theirs alone. Deleting the account deletes them
        // (AccountDeletion, as its Players stay as Former players); the cascades are for a Stage or Player removed.
        modelBuilder.Entity<AvailableDay>(day =>
        {
            day.HasKey(d => new { d.StageId, d.PlayerId, d.Date });
            day.HasOne(d => d.Stage).WithMany().HasForeignKey(d => d.StageId).OnDelete(DeleteBehavior.Cascade);
            day.HasOne(d => d.Player).WithMany().HasForeignKey(d => d.PlayerId).OnDelete(DeleteBehavior.Cascade);
            day.Ignore(d => d.Times);
            day.ToTable(table =>
            {
                table.HasCheckConstraint("CK_AvailableDays_Window", Checks.Window);
                table.HasCheckConstraint("CK_AvailableDays_AnyTime", """NOT "AnyTime" OR "From" IS NULL""");
            });
        });

        // A Foursomes tie the Players marked: one answer per place a Division's tie decides. Deleting an account
        // keeps its Players, as Former players; should a Player row itself go, its answer stays, without who gave it.
        modelBuilder.Entity<TieMark>(mark =>
        {
            mark.HasKey(m => new { m.StageId, m.Division, m.Place });
            mark.HasOne(m => m.Stage).WithMany().HasForeignKey(m => m.StageId).OnDelete(DeleteBehavior.Cascade);
            mark.HasOne(m => m.MarkedBy).WithMany().HasForeignKey(m => m.MarkedById).OnDelete(DeleteBehavior.SetNull);
        });
    }
}
