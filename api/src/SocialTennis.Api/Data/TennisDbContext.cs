using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Authentication;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Data;

public class TennisDbContext(DbContextOptions<TennisDbContext> options) : DbContext(options)
{
    public DbSet<Club> Clubs => Set<Club>();

    public DbSet<Court> Courts => Set<Court>();

    public DbSet<CourtClosure> CourtClosures => Set<CourtClosure>();

    public DbSet<User> Users => Set<User>();

    public DbSet<ExternalLogin> ExternalLogins => Set<ExternalLogin>();

    public DbSet<MagicLinkToken> MagicLinkTokens => Set<MagicLinkToken>();

    public DbSet<SessionToken> SessionTokens => Set<SessionToken>();

    public DbSet<Player> Players => Set<Player>();

    public DbSet<ClubMembership> ClubMemberships => Set<ClubMembership>();

    public DbSet<LevelChange> LevelChanges => Set<LevelChange>();

    public DbSet<ClubInvite> ClubInvites => Set<ClubInvite>();

    public DbSet<ClubRole> ClubRoles => Set<ClubRole>();

    public DbSet<LeagueManager> LeagueManagers => Set<LeagueManager>();

    public DbSet<League> Leagues => Set<League>();

    public DbSet<LeagueParticipant> LeagueParticipants => Set<LeagueParticipant>();

    public DbSet<LeagueJoinRequest> LeagueJoinRequests => Set<LeagueJoinRequest>();

    public DbSet<Team> Teams => Set<Team>();

    public DbSet<Stage> Stages => Set<Stage>();

    public DbSet<LadderPlace> LadderPlaces => Set<LadderPlace>();

    public DbSet<Game> Games => Set<Game>();

    public DbSet<GameSide> GameSides => Set<GameSide>();

    public DbSet<Score> Scores => Set<Score>();

    public DbSet<ScoreConfirmation> ScoreConfirmations => Set<ScoreConfirmation>();

    public DbSet<GameSubstitute> GameSubstitutes => Set<GameSubstitute>();

    public DbSet<GamePlayed> GamesPlayed => Set<GamePlayed>();

    public DbSet<TieMark> TieMarks => Set<TieMark>();

    public DbSet<AvailableDay> AvailableDays => Set<AvailableDay>();

    public DbSet<DefaultTime> DefaultTimes => Set<DefaultTime>();

    public DbSet<UserNotification> UserNotifications => Set<UserNotification>();
    public DbSet<PushDevice> PushDevices => Set<PushDevice>();

    /// <summary>A time window: any time (no ends), or both ends, the second after the first. Quoted: both names are SQL keywords.</summary>
    private const string WindowCheck = """("From" IS NULL AND "To" IS NULL) OR ("From" IS NOT NULL AND "To" IS NOT NULL AND "From" < "To")""";

    private const string LevelRangeCheck = """("MinLevel" IS NULL) = ("MaxLevel" IS NULL) AND ("MinLevel" IS NULL OR "MinLevel" <= "MaxLevel")""";

    private static string LevelCheck(string column) =>
        $"""
        "{column}" IS NULL OR "{column}" BETWEEN {Player.MinLevel} AND {Player.MaxLevel}
        """;

    /// <summary>A Game has two Sides, 1 and 2: the code works out the other as 3 less this one.</summary>
    private static string SideCheck(string column) =>
        $"""
        "{column}" IN (1, 2)
        """;

    public DbSet<WithdrawalRequest> WithdrawalRequests => Set<WithdrawalRequest>();

    public DbSet<ScoreChange> ScoreChanges => Set<ScoreChange>();

    public DbSet<Social> Socials => Set<Social>();

    public DbSet<SocialSession> SocialSessions => Set<SocialSession>();

    public DbSet<CoachingSession> CoachingSessions => Set<CoachingSession>();

    public DbSet<CoachingWeek> CoachingWeeks => Set<CoachingWeek>();

    public DbSet<CoachingReply> CoachingReplies => Set<CoachingReply>();

    public DbSet<CoachingFollow> CoachingFollows => Set<CoachingFollow>();

    public DbSet<Coach> Coaches => Set<Coach>();

    public DbSet<SocialManager> SocialManagers => Set<SocialManager>();

    public DbSet<SocialInvitation> SocialInvitations => Set<SocialInvitation>();

    public DbSet<SocialFollow> SocialFollows => Set<SocialFollow>();

    public DbSet<SocialRating> SocialRatings => Set<SocialRating>();

    public DbSet<SocialReply> SocialReplies => Set<SocialReply>();

    public DbSet<SocialDraw> SocialDraws => Set<SocialDraw>();

    public DbSet<SocialDrawPlace> SocialDrawPlaces => Set<SocialDrawPlace>();

    public DbSet<SocialGame> SocialGames => Set<SocialGame>();

    public DbSet<SocialRoundPlace> SocialRoundPlaces => Set<SocialRoundPlace>();

    public DbSet<PastResultsUpload> PastResultsUploads => Set<PastResultsUpload>();

    public DbSet<PastResult> PastResults => Set<PastResult>();

    public DbSet<PastResultRefusal> PastResultRefusals => Set<PastResultRefusal>();

    public DbSet<PastResultPlayer> PastResultPlayers => Set<PastResultPlayer>();

    /// <summary>
    /// A moment as a clock in this time zone shows it, for a query to take a Club's date from: Postgres's own
    /// <c>timezone</c>. Npgsql translates <see cref="TimeZoneInfo"/>'s conversions for a column only, not for the time now.
    /// </summary>
    public static DateTime ClockIn(string timeZone, DateTime utc) => throw new NotSupportedException("For a query alone.");

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.HasDbFunction(() => ClockIn("", default)).HasName("timezone").IsBuiltIn().HasStoreType("timestamp without time zone");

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
                table.HasCheckConstraint("CK_Socials_Levels", LevelRangeCheck);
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
                table.HasCheckConstraint("CK_SocialReplies_GuestLevel", LevelCheck("GuestLevel"));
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

        modelBuilder.Entity<CoachingSession>(session =>
        {
            session.Property(s => s.Name).HasMaxLength(CoachingSession.NameMaxLength);
            session.Property(s => s.Note).HasMaxLength(CoachingSession.NoteMaxLength);
            session.HasOne(s => s.Club).WithMany().OnDelete(DeleteBehavior.Cascade);
            session.ToTable(table =>
            {
                table.HasCheckConstraint("CK_CoachingSessions_Times", "\"StartTime\" < \"EndTime\"");
                table.HasCheckConstraint("CK_CoachingSessions_Places", "\"Places\" > 0");
                table.HasCheckConstraint("CK_CoachingSessions_Levels", LevelRangeCheck);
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

        modelBuilder.Entity<User>(user =>
        {
            user.Property(u => u.Email).HasMaxLength(320);
            user.HasIndex(u => u.Email).IsUnique();
            // In the database, since the API before this column adds rows without it during a release.
            user.Property(u => u.NotificationGroupsOff).HasDefaultValue(NotificationGroups.None);
        });

        modelBuilder.Entity<ExternalLogin>(login =>
        {
            login.Property(l => l.Provider).HasMaxLength(100);
            login.Property(l => l.Subject).HasMaxLength(300);
            login.HasIndex(l => new { l.Provider, l.Subject }).IsUnique();
            login.HasOne(l => l.User).WithMany(u => u.ExternalLogins).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<MagicLinkToken>(token =>
        {
            token.Property(t => t.TokenHash).HasMaxLength(64);
            token.HasIndex(t => t.TokenHash).IsUnique();
            token.Property(t => t.RequestHash).HasMaxLength(64);
            token.HasIndex(t => t.RequestHash).IsUnique();
            token.Property(t => t.CodeHash).HasMaxLength(64);
            // In the database, since the API before this column adds rows without it during a release.
            token.Property(t => t.CodeTries).HasDefaultValue(0);
            // Same length as User.Email. No foreign key: the User may not exist yet.
            token.Property(t => t.Email).HasMaxLength(320);
            token.Property(t => t.ClientHash).HasMaxLength(64);
            token.HasIndex(t => t.Email);
        });

        modelBuilder.Entity<Player>(player =>
        {
            player.Property(p => p.Name).HasMaxLength(Player.NameMaxLength);
            // Restrict: a User is deleted only through AccountDeletion, which first makes its Players Former players.
            player.HasOne(p => p.User).WithMany().HasForeignKey(p => p.UserId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<ClubMembership>(membership =>
        {
            membership.HasKey(m => new { m.PlayerId, m.ClubId });
            membership.HasOne(m => m.Player).WithMany(p => p.Memberships).OnDelete(DeleteBehavior.Cascade);
            membership.HasOne(m => m.Club).WithMany().OnDelete(DeleteBehavior.Cascade);
            membership.ToTable(table => table.HasCheckConstraint("CK_ClubMemberships_Level", LevelCheck("Level")));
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
            change.ToTable(table => table.HasCheckConstraint("CK_LevelChanges_Level", LevelCheck("Level")));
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

        modelBuilder.Entity<Team>(team =>
        {
            team.HasOne(t => t.League).WithMany(l => l.Teams).OnDelete(DeleteBehavior.Cascade);
        });

        // The ladder. Every row below carries its League's id, so
        // composite keys keep a Stage's places, Games and Sides, and the Teams
        // they name, in one League. A Team on a ladder or in a Game can't be
        // deleted (NoAction): the handlers refuse first (LeagueLadder).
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
                table.HasCheckConstraint("CK_AvailableDays_Window", WindowCheck);
                table.HasCheckConstraint("CK_AvailableDays_AnyTime", """NOT "AnyTime" OR "From" IS NULL""");
            });
        });
        modelBuilder.Entity<DefaultTime>(time =>
        {
            time.HasKey(t => new { t.PlayerId, t.Weekday });
            time.HasOne(t => t.Player).WithMany().HasForeignKey(t => t.PlayerId).OnDelete(DeleteBehavior.Cascade);
            time.ToTable(table => table.HasCheckConstraint("CK_DefaultTimes_Window", WindowCheck));
        });
        // A Team plays a Game once. A Side is one Team, or in Foursomes two
        // Players' Teams of one, so the key is the Team, not the Side.
        modelBuilder.Entity<GameSide>(side =>
        {
            side.HasKey(s => new { s.GameId, s.TeamId });
            side.HasIndex(s => new { s.GameId, s.Side });
            side.ToTable(table => table.HasCheckConstraint("CK_GameSides_Side", SideCheck("Side")));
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
            played.ToTable(table => table.HasCheckConstraint("CK_GamesPlayed_Side", SideCheck("Side")));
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

        // A Foursomes tie the Players marked: one answer per place a Division's tie decides. Deleting an account
        // keeps its Players, as Former players; should a Player row itself go, its answer stays, without who gave it.
        modelBuilder.Entity<TieMark>(mark =>
        {
            mark.HasKey(m => new { m.StageId, m.Division, m.Place });
            mark.HasOne(m => m.Stage).WithMany().HasForeignKey(m => m.StageId).OnDelete(DeleteBehavior.Cascade);
            mark.HasOne(m => m.MarkedBy).WithMany().HasForeignKey(m => m.MarkedById).OnDelete(DeleteBehavior.SetNull);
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
            score.ToTable(table => table.HasCheckConstraint("CK_Scores_Winner", SideCheck("Winner")));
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
            confirmation.ToTable(table => table.HasCheckConstraint("CK_ScoreConfirmations_AskedSide", SideCheck("AskedSide")));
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

        modelBuilder.Entity<LeagueJoinRequest>(request =>
        {
            // One per Player and League, decided or not: a second ask is refused.
            request.HasKey(r => new { r.LeagueId, r.PlayerId });
            request.HasOne(r => r.League).WithMany(l => l.JoinRequests).OnDelete(DeleteBehavior.Cascade);
            request.HasOne(r => r.Player).WithMany().HasForeignKey(r => r.PlayerId).OnDelete(DeleteBehavior.Cascade);
            request.HasOne(r => r.Partner).WithMany().HasForeignKey(r => r.PartnerId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<UserNotification>(notification =>
        {
            // One per User for each thing: InAppChannel's upsert relies on it. It also finds a User's own.
            // Nulls count as equal (Npgsql, "Treating nulls as non-distinct"): a Game's has no invitation, and the reverse.
            notification.HasIndex(n => new { n.UserId, n.GameId, n.SocialId, n.PlayerId, n.WeekDate, n.ClubId, n.TakenOffPlayerId, n.LeagueId, n.CoachingSessionId }).IsUnique().AreNullsDistinct(false);
            // Hold nothing to a rule of their own. The upserts of the versions before each of the rest came name these
            // columns, and those versions still run for a moment on this schema (docs/architecture.md, "Release flow"). A
            // later release drops them.
            notification.HasIndex(n => new { n.UserId, n.GameId, n.SocialId, n.PlayerId, n.WeekDate, n.ClubId, n.TakenOffPlayerId, n.LeagueId }).IsUnique();
            notification.HasIndex(n => new { n.UserId, n.GameId, n.SocialId, n.PlayerId, n.WeekDate, n.ClubId, n.TakenOffPlayerId }).IsUnique();
            notification.HasIndex(n => new { n.UserId, n.GameId, n.SocialId, n.PlayerId, n.WeekDate, n.ClubId }).IsUnique();
            notification.HasIndex(n => new { n.UserId, n.GameId, n.SocialId, n.PlayerId, n.WeekDate }).IsUnique();
            notification.HasIndex(n => new { n.UserId, n.GameId, n.SocialId, n.PlayerId }).IsUnique();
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

        modelBuilder.Entity<SessionToken>(token =>
        {
            token.Property(t => t.TokenHash).HasMaxLength(64);
            token.HasIndex(t => t.TokenHash).IsUnique();
            token.HasOne(t => t.User).WithMany().OnDelete(DeleteBehavior.Cascade);
        });
    }
}
