using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Data.Model;

public static class SocialModel
{
    public static void Configure(ModelBuilder modelBuilder)
    {
        // Times are time-of-day in the Club's zone: TimeOnly is Postgres's "time without time zone", and DateOnly its
        // "date" (Npgsql docs, default type mappings), so neither needs a conversion.
        modelBuilder.Entity<Social>(social =>
        {
            social.Property(s => s.Name).HasMaxLength(Social.NameMaxLength);
            social.HasIndex(s => s.ClubId);
            // In the database, since the API before these columns adds rows without them during a release.
            social.Property(s => s.DrawsUseSocialRating).HasDefaultValue(false);
            social.Property(s => s.ShowRatingsToMembers).HasDefaultValue(false);
            social.HasOne(s => s.Club).WithMany().OnDelete(DeleteBehavior.Cascade);
            social.ToTable(table =>
            {
                table.HasCheckConstraint("CK_Socials_Times", "\"StartTime\" < \"EndTime\"");
                table.HasCheckConstraint("CK_Socials_Levels", Checks.LevelRange);
            });
        });

        // One row per Social and date, made when it's needed.
        modelBuilder.Entity<SocialSession>(session =>
        {
            session.HasKey(s => new { s.SocialId, s.Date });
            session.Property(s => s.Note).HasMaxLength(SocialSession.NoteMaxLength);
            session.HasOne(s => s.Social).WithMany().OnDelete(DeleteBehavior.Cascade);
            session.ToTable(table => table.HasCheckConstraint(
                "CK_SocialSessions_Times",
                """("StartTime" IS NULL AND "EndTime" IS NULL) OR ("StartTime" IS NOT NULL AND "EndTime" IS NOT NULL AND "StartTime" < "EndTime")"""));
        });

        // A week's replies and guests: on the week's row, and gone with it.
        modelBuilder.Entity<SocialReply>(reply =>
        {
            reply.HasOne(r => r.Session).WithMany()
                .HasForeignKey(r => new { r.SocialId, r.Date })
                .OnDelete(DeleteBehavior.Cascade);
            // Players are never deleted: a deleted User's become Former players.
            reply.HasOne(r => r.Player).WithMany().HasForeignKey(r => r.PlayerId).OnDelete(DeleteBehavior.Cascade);
            // One reply per Player a week. A guest has no Player, and Postgres counts nulls as distinct in a unique
            // index (Npgsql docs, "Treating nulls as non-distinct"), so a week takes any number of guests.
            reply.HasIndex(r => new { r.SocialId, r.Date, r.PlayerId }).IsUnique();
            // No unique position: a reorder swaps them in one save, and the Social's lock keeps writes apart.
            reply.Property(r => r.GuestName).HasMaxLength(SocialReply.GuestNameMaxLength);
            reply.ToTable(table =>
            {
                // A Player, or a guest, perhaps with a Level, who is always In.
                table.HasCheckConstraint(
                    "CK_SocialReplies_Guest",
                    """("PlayerId" IS NOT NULL OR "Answer" = 1) AND ("PlayerId" IS NULL OR ("GuestName" IS NULL AND "GuestLevel" IS NULL))""");
                table.HasCheckConstraint("CK_SocialReplies_GuestLevel", Checks.Level("GuestLevel"));
            });
        });

        modelBuilder.Entity<SocialDraw>(draw =>
        {
            draw.HasKey(d => new { d.SocialId, d.Date });
            draw.HasOne(d => d.Session).WithOne()
                .HasForeignKey<SocialDraw>(d => new { d.SocialId, d.Date })
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<SocialDrawPlace>(place =>
        {
            place.HasKey(p => new { p.SocialId, p.Date, p.Place });
            place.HasOne(p => p.Draw).WithMany()
                .HasForeignKey(p => new { p.SocialId, p.Date })
                .OnDelete(DeleteBehavior.Cascade);
            // A name taken off, or gone with their account, empties its place in the database, loaded or not: the
            // default for an optional key (ClientSetNull) is a Restrict there (EF Core docs, "Cascade delete").
            place.HasOne(p => p.Entry).WithMany()
                .HasForeignKey(p => p.EntryId)
                .OnDelete(DeleteBehavior.SetNull);
            // A name holds one place at most; empty places are nulls, which Postgres counts as distinct.
            place.HasIndex(p => p.EntryId).IsUnique();
        });

        modelBuilder.Entity<SocialGame>(game =>
        {
            game.HasOne(g => g.Draw).WithMany()
                .HasForeignKey(g => new { g.SocialId, g.Date })
                .OnDelete(DeleteBehavior.Cascade);
            game.HasIndex(g => new { g.SocialId, g.Date, g.Round, g.Court }).IsUnique();
            game.Ignore(g => g.Singles);
            game.Ignore(g => g.Scored);
            game.Ignore(g => g.Winner);
            // Postgres's own row version, xmin (Npgsql docs, "Concurrency tokens"), as a League Score's (ADR-0018).
            game.Property(g => g.Version).IsRowVersion();
            game.ToTable(table =>
            {
                // Doubles has a partner on both sides, singles on neither.
                table.HasCheckConstraint("CK_SocialGames_Sides", """("Side1Second" IS NULL) = ("Side2Second" IS NULL)""");
                // A score is both sides' games, or none.
                table.HasCheckConstraint(
                    "CK_SocialGames_Score",
                    $"""("Side1Games" IS NULL) = ("Side2Games" IS NULL) AND ("Side1Games" IS NULL) = ("ScoredAt" IS NULL) AND ("Side1Games" IS NULL OR ("Side1Games" BETWEEN 0 AND {SocialGame.MaxGames} AND "Side2Games" BETWEEN 0 AND {SocialGame.MaxGames}))""");
            });
        });

        modelBuilder.Entity<SocialRoundPlace>(kept =>
        {
            kept.HasKey(k => new { k.SocialId, k.Date, k.Round, k.Place });
            kept.HasOne(k => k.Draw).WithMany()
                .HasForeignKey(k => new { k.SocialId, k.Date })
                .OnDelete(DeleteBehavior.Cascade);
            // Taken off, a name's id empties here in the database; the Player or the guest's name stays.
            kept.HasOne(k => k.Entry).WithMany()
                .HasForeignKey(k => k.EntryId)
                .OnDelete(DeleteBehavior.SetNull);
            kept.HasIndex(k => k.EntryId);
            // Players are never deleted: a deleted User's become Former players.
            kept.HasOne(k => k.Player).WithMany().HasForeignKey(k => k.PlayerId).OnDelete(DeleteBehavior.Cascade);
            kept.HasIndex(k => k.PlayerId);
            kept.HasOne(k => k.CreditedPlayer).WithMany().HasForeignKey(k => k.CreditedPlayerId).OnDelete(DeleteBehavior.SetNull);
            kept.HasIndex(k => new { k.SocialId, k.Date, k.Round, k.CreditedPlayerId })
                .IsUnique().HasFilter("\"CreditedPlayerId\" IS NOT NULL");
            kept.ToTable(table => table.HasCheckConstraint(
                "CK_SocialRoundPlaces_Credit", """("PlayerId" IS NULL OR "CreditedPlayerId" IS NULL)"""));
            kept.Property(k => k.GuestName).HasMaxLength(SocialReply.GuestNameMaxLength);
            kept.ToTable(table => table.HasCheckConstraint("CK_SocialRoundPlaces_Guest", """("PlayerId" IS NULL OR "GuestName" IS NULL)"""));
        });

        modelBuilder.Entity<SocialManager>(manager =>
        {
            manager.HasKey(m => new { m.SocialId, m.UserId });
            // Every request of a manager's looks up what they run.
            manager.HasIndex(m => m.UserId);
            manager.HasOne(m => m.Social).WithMany().OnDelete(DeleteBehavior.Cascade);
            manager.HasOne(m => m.User).WithMany().OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<SocialInvitation>(invitation =>
        {
            invitation.HasKey(i => new { i.SocialId, i.PlayerId });
            // Every read of a member's Socials looks up those their Players are invited to.
            invitation.HasIndex(i => i.PlayerId);
            invitation.HasOne(i => i.Social).WithMany().OnDelete(DeleteBehavior.Cascade);
            // Players are never deleted: a deleted User's become Former players, in no Club, so no invitation counts.
            invitation.HasOne(i => i.Player).WithMany().OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<SocialFollow>(follow =>
        {
            follow.HasKey(f => new { f.SocialId, f.PlayerId });
            follow.HasOne(f => f.Social).WithMany().OnDelete(DeleteBehavior.Cascade);
            follow.HasOne(f => f.Membership).WithMany()
                .HasForeignKey(f => new { f.PlayerId, f.ClubId })
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<SocialRating>(rating =>
        {
            rating.HasKey(r => new { r.SocialId, r.PlayerId });
            rating.HasOne(r => r.Social).WithMany().OnDelete(DeleteBehavior.Cascade);
            // The membership's, as the Club's Rating is: gone with it, so someone who comes back has none until the next run.
            rating.HasOne(r => r.Membership).WithMany()
                .HasForeignKey(r => new { r.PlayerId, r.ClubId })
                .OnDelete(DeleteBehavior.Cascade);
            rating.HasIndex(r => r.ClubId);
        });
    }
}
