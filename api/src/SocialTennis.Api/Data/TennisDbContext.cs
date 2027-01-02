using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Data.Model;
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

    public DbSet<ScoreChange> ScoreChanges => Set<ScoreChange>();

    public DbSet<ScoreConfirmation> ScoreConfirmations => Set<ScoreConfirmation>();

    public DbSet<GameSubstitute> GameSubstitutes => Set<GameSubstitute>();

    public DbSet<GamePlayed> GamesPlayed => Set<GamePlayed>();

    public DbSet<TieMark> TieMarks => Set<TieMark>();

    public DbSet<WithdrawalRequest> WithdrawalRequests => Set<WithdrawalRequest>();

    public DbSet<AvailableDay> AvailableDays => Set<AvailableDay>();

    public DbSet<DefaultTime> DefaultTimes => Set<DefaultTime>();

    public DbSet<UserNotification> UserNotifications => Set<UserNotification>();

    public DbSet<PushDevice> PushDevices => Set<PushDevice>();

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

    public DbSet<Challenge> Challenges => Set<Challenge>();

    public DbSet<ChallengePlayer> ChallengePlayers => Set<ChallengePlayer>();

    public DbSet<ChallengeScore> ChallengeScores => Set<ChallengeScore>();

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
        AccountModel.Configure(modelBuilder);
        ClubModel.Configure(modelBuilder);
        LeagueModel.Configure(modelBuilder);
        GameModel.Configure(modelBuilder);
        SocialModel.Configure(modelBuilder);
        CoachingModel.Configure(modelBuilder);
        ChallengeModel.Configure(modelBuilder);
        PastResultsModel.Configure(modelBuilder);
        NotificationModel.Configure(modelBuilder);
    }
}
