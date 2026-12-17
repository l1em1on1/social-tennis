using System;
using System.Collections.Generic;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SocialTennis.Api.Migrations
{
    /// <inheritdoc />
    public partial class InitialCreate : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "Clubs",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    Name = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    TimeZone = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    JoinCode = table.Column<string>(type: "character varying(22)", maxLength: 22, nullable: true),
                    UsesWorkedOutRating = table.Column<bool>(type: "boolean", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Clubs", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "MagicLinkTokens",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    Email = table.Column<string>(type: "character varying(320)", maxLength: 320, nullable: false),
                    ClientHash = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    TokenHash = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    ExpiresAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    UsedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_MagicLinkTokens", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "Users",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    Email = table.Column<string>(type: "character varying(320)", maxLength: 320, nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    LastSignedInAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    Roles = table.Column<int>(type: "integer", nullable: false),
                    NotificationsOff = table.Column<bool>(type: "boolean", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Users", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "ClubInvites",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    ClubId = table.Column<Guid>(type: "uuid", nullable: false),
                    Email = table.Column<string>(type: "character varying(320)", maxLength: 320, nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ClubInvites", x => x.Id);
                    table.ForeignKey(
                        name: "FK_ClubInvites_Clubs_ClubId",
                        column: x => x.ClubId,
                        principalTable: "Clubs",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "Courts",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    ClubId = table.Column<Guid>(type: "uuid", nullable: false),
                    Number = table.Column<int>(type: "integer", nullable: false),
                    Surface = table.Column<int>(type: "integer", nullable: false),
                    Lights = table.Column<bool>(type: "boolean", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Courts", x => x.Id);
                    table.CheckConstraint("CK_Courts_Number", "\"Number\" BETWEEN 1 AND 99");
                    table.ForeignKey(
                        name: "FK_Courts_Clubs_ClubId",
                        column: x => x.ClubId,
                        principalTable: "Clubs",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "Leagues",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    ClubId = table.Column<Guid>(type: "uuid", nullable: false),
                    Name = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    Type = table.Column<int>(type: "integer", nullable: false),
                    Structure = table.Column<int>(type: "integer", nullable: false),
                    StartDate = table.Column<DateOnly>(type: "date", nullable: false),
                    EndDate = table.Column<DateOnly>(type: "date", nullable: false),
                    StageRoll = table.Column<int>(type: "integer", nullable: true),
                    DivisionSize = table.Column<int>(type: "integer", nullable: true),
                    StandingsMode = table.Column<int>(type: "integer", nullable: true),
                    SubstitutesAllowed = table.Column<bool>(type: "boolean", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    ScoreFormat_GamesPerSet = table.Column<int>(type: "integer", nullable: false),
                    ScoreFormat_MatchTiebreakDecider = table.Column<bool>(type: "boolean", nullable: false),
                    ScoreFormat_SetsPerGame = table.Column<int>(type: "integer", nullable: false),
                    StageLength_Count = table.Column<int>(type: "integer", nullable: false),
                    StageLength_Unit = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Leagues", x => x.Id);
                    table.ForeignKey(
                        name: "FK_Leagues_Clubs_ClubId",
                        column: x => x.ClubId,
                        principalTable: "Clubs",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "Socials",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    ClubId = table.Column<Guid>(type: "uuid", nullable: false),
                    Name = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    Weekday = table.Column<int>(type: "integer", nullable: false),
                    StartTime = table.Column<TimeOnly>(type: "time without time zone", nullable: false),
                    EndTime = table.Column<TimeOnly>(type: "time without time zone", nullable: false),
                    RoundMinutes = table.Column<int>(type: "integer", nullable: false),
                    CourtIds = table.Column<List<Guid>>(type: "uuid[]", nullable: false),
                    Format = table.Column<int>(type: "integer", nullable: false),
                    RiverStart = table.Column<int>(type: "integer", nullable: true),
                    Singles = table.Column<int>(type: "integer", nullable: false),
                    MinLevel = table.Column<int>(type: "integer", nullable: true),
                    MaxLevel = table.Column<int>(type: "integer", nullable: true),
                    Gender = table.Column<int>(type: "integer", nullable: true),
                    InvitationOnly = table.Column<bool>(type: "boolean", nullable: false),
                    KeepScores = table.Column<bool>(type: "boolean", nullable: false),
                    RatingWeight = table.Column<int>(type: "integer", nullable: false),
                    FirstDate = table.Column<DateOnly>(type: "date", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    EndedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Socials", x => x.Id);
                    table.CheckConstraint("CK_Socials_Levels", "(\"MinLevel\" IS NULL) = (\"MaxLevel\" IS NULL) AND (\"MinLevel\" IS NULL OR \"MinLevel\" <= \"MaxLevel\")");
                    table.CheckConstraint("CK_Socials_Times", "\"StartTime\" < \"EndTime\"");
                    table.ForeignKey(
                        name: "FK_Socials_Clubs_ClubId",
                        column: x => x.ClubId,
                        principalTable: "Clubs",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "ClubRoles",
                columns: table => new
                {
                    ClubId = table.Column<Guid>(type: "uuid", nullable: false),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    Kind = table.Column<int>(type: "integer", nullable: false),
                    GrantedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ClubRoles", x => new { x.ClubId, x.UserId, x.Kind });
                    table.ForeignKey(
                        name: "FK_ClubRoles_Clubs_ClubId",
                        column: x => x.ClubId,
                        principalTable: "Clubs",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_ClubRoles_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "ExternalLogins",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    Provider = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    Subject = table.Column<string>(type: "character varying(300)", maxLength: 300, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ExternalLogins", x => x.Id);
                    table.ForeignKey(
                        name: "FK_ExternalLogins_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "Players",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    Name = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    Gender = table.Column<int>(type: "integer", nullable: true),
                    UserId = table.Column<Guid>(type: "uuid", nullable: true),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Players", x => x.Id);
                    table.ForeignKey(
                        name: "FK_Players_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "SessionTokens",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    TokenHash = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    ExpiresAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    RevokedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SessionTokens", x => x.Id);
                    table.ForeignKey(
                        name: "FK_SessionTokens_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "CourtClosures",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    CourtId = table.Column<Guid>(type: "uuid", nullable: false),
                    FirstDay = table.Column<DateOnly>(type: "date", nullable: false),
                    LastDay = table.Column<DateOnly>(type: "date", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CourtClosures", x => x.Id);
                    table.CheckConstraint("CK_CourtClosures_Days", "\"LastDay\" IS NULL OR \"LastDay\" >= \"FirstDay\"");
                    table.ForeignKey(
                        name: "FK_CourtClosures_Courts_CourtId",
                        column: x => x.CourtId,
                        principalTable: "Courts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "LeagueManagers",
                columns: table => new
                {
                    LeagueId = table.Column<Guid>(type: "uuid", nullable: false),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    AssignedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_LeagueManagers", x => new { x.LeagueId, x.UserId });
                    table.ForeignKey(
                        name: "FK_LeagueManagers_Leagues_LeagueId",
                        column: x => x.LeagueId,
                        principalTable: "Leagues",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_LeagueManagers_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "Stages",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    LeagueId = table.Column<Guid>(type: "uuid", nullable: false),
                    Number = table.Column<int>(type: "integer", nullable: false),
                    StartDate = table.Column<DateOnly>(type: "date", nullable: false),
                    EndDate = table.Column<DateOnly>(type: "date", nullable: false),
                    OpenedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    ClosedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Stages", x => x.Id);
                    table.UniqueConstraint("AK_Stages_LeagueId_Id", x => new { x.LeagueId, x.Id });
                    table.ForeignKey(
                        name: "FK_Stages_Leagues_LeagueId",
                        column: x => x.LeagueId,
                        principalTable: "Leagues",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "Teams",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    LeagueId = table.Column<Guid>(type: "uuid", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    WithdrawnAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    PartnerSwappedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Teams", x => x.Id);
                    table.UniqueConstraint("AK_Teams_LeagueId_Id", x => new { x.LeagueId, x.Id });
                    table.ForeignKey(
                        name: "FK_Teams_Leagues_LeagueId",
                        column: x => x.LeagueId,
                        principalTable: "Leagues",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "SocialManagers",
                columns: table => new
                {
                    SocialId = table.Column<Guid>(type: "uuid", nullable: false),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    AssignedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SocialManagers", x => new { x.SocialId, x.UserId });
                    table.ForeignKey(
                        name: "FK_SocialManagers_Socials_SocialId",
                        column: x => x.SocialId,
                        principalTable: "Socials",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_SocialManagers_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "SocialSessions",
                columns: table => new
                {
                    SocialId = table.Column<Guid>(type: "uuid", nullable: false),
                    Date = table.Column<DateOnly>(type: "date", nullable: false),
                    StartTime = table.Column<TimeOnly>(type: "time without time zone", nullable: true),
                    EndTime = table.Column<TimeOnly>(type: "time without time zone", nullable: true),
                    CourtIds = table.Column<List<Guid>>(type: "uuid[]", nullable: true),
                    Format = table.Column<int>(type: "integer", nullable: true),
                    RiverStart = table.Column<int>(type: "integer", nullable: true),
                    Singles = table.Column<int>(type: "integer", nullable: true),
                    RoundMinutes = table.Column<int>(type: "integer", nullable: true),
                    KeepScores = table.Column<bool>(type: "boolean", nullable: true),
                    Note = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: true),
                    CancelledAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    OpenedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SocialSessions", x => new { x.SocialId, x.Date });
                    table.CheckConstraint("CK_SocialSessions_Times", "(\"StartTime\" IS NULL AND \"EndTime\" IS NULL) OR (\"StartTime\" IS NOT NULL AND \"EndTime\" IS NOT NULL AND \"StartTime\" < \"EndTime\")");
                    table.ForeignKey(
                        name: "FK_SocialSessions_Socials_SocialId",
                        column: x => x.SocialId,
                        principalTable: "Socials",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "ClubMemberships",
                columns: table => new
                {
                    PlayerId = table.Column<Guid>(type: "uuid", nullable: false),
                    ClubId = table.Column<Guid>(type: "uuid", nullable: false),
                    Status = table.Column<int>(type: "integer", nullable: false),
                    RequestedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    Level = table.Column<int>(type: "integer", nullable: true),
                    WorkedOutRating = table.Column<int>(type: "integer", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ClubMemberships", x => new { x.PlayerId, x.ClubId });
                    table.CheckConstraint("CK_ClubMemberships_Level", "\"Level\" IS NULL OR \"Level\" BETWEEN 1 AND 5");
                    table.ForeignKey(
                        name: "FK_ClubMemberships_Clubs_ClubId",
                        column: x => x.ClubId,
                        principalTable: "Clubs",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_ClubMemberships_Players_PlayerId",
                        column: x => x.PlayerId,
                        principalTable: "Players",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "DefaultTimes",
                columns: table => new
                {
                    PlayerId = table.Column<Guid>(type: "uuid", nullable: false),
                    Weekday = table.Column<int>(type: "integer", nullable: false),
                    From = table.Column<TimeOnly>(type: "time without time zone", nullable: true),
                    To = table.Column<TimeOnly>(type: "time without time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DefaultTimes", x => new { x.PlayerId, x.Weekday });
                    table.CheckConstraint("CK_DefaultTimes_Window", "(\"From\" IS NULL AND \"To\" IS NULL) OR (\"From\" IS NOT NULL AND \"To\" IS NOT NULL AND \"From\" < \"To\")");
                    table.ForeignKey(
                        name: "FK_DefaultTimes_Players_PlayerId",
                        column: x => x.PlayerId,
                        principalTable: "Players",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "LeagueJoinRequests",
                columns: table => new
                {
                    LeagueId = table.Column<Guid>(type: "uuid", nullable: false),
                    PlayerId = table.Column<Guid>(type: "uuid", nullable: false),
                    PartnerId = table.Column<Guid>(type: "uuid", nullable: true),
                    Status = table.Column<int>(type: "integer", nullable: false),
                    RequestedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    DecidedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_LeagueJoinRequests", x => new { x.LeagueId, x.PlayerId });
                    table.ForeignKey(
                        name: "FK_LeagueJoinRequests_Leagues_LeagueId",
                        column: x => x.LeagueId,
                        principalTable: "Leagues",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_LeagueJoinRequests_Players_PartnerId",
                        column: x => x.PartnerId,
                        principalTable: "Players",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_LeagueJoinRequests_Players_PlayerId",
                        column: x => x.PlayerId,
                        principalTable: "Players",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "SocialInvitations",
                columns: table => new
                {
                    SocialId = table.Column<Guid>(type: "uuid", nullable: false),
                    PlayerId = table.Column<Guid>(type: "uuid", nullable: false),
                    InvitedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SocialInvitations", x => new { x.SocialId, x.PlayerId });
                    table.ForeignKey(
                        name: "FK_SocialInvitations_Players_PlayerId",
                        column: x => x.PlayerId,
                        principalTable: "Players",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_SocialInvitations_Socials_SocialId",
                        column: x => x.SocialId,
                        principalTable: "Socials",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "AvailableDays",
                columns: table => new
                {
                    StageId = table.Column<Guid>(type: "uuid", nullable: false),
                    PlayerId = table.Column<Guid>(type: "uuid", nullable: false),
                    Date = table.Column<DateOnly>(type: "date", nullable: false),
                    AnyTime = table.Column<bool>(type: "boolean", nullable: false),
                    From = table.Column<TimeOnly>(type: "time without time zone", nullable: true),
                    To = table.Column<TimeOnly>(type: "time without time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AvailableDays", x => new { x.StageId, x.PlayerId, x.Date });
                    table.CheckConstraint("CK_AvailableDays_AnyTime", "NOT \"AnyTime\" OR \"From\" IS NULL");
                    table.CheckConstraint("CK_AvailableDays_Window", "(\"From\" IS NULL AND \"To\" IS NULL) OR (\"From\" IS NOT NULL AND \"To\" IS NOT NULL AND \"From\" < \"To\")");
                    table.ForeignKey(
                        name: "FK_AvailableDays_Players_PlayerId",
                        column: x => x.PlayerId,
                        principalTable: "Players",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_AvailableDays_Stages_StageId",
                        column: x => x.StageId,
                        principalTable: "Stages",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "Games",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    LeagueId = table.Column<Guid>(type: "uuid", nullable: false),
                    StageId = table.Column<Guid>(type: "uuid", nullable: false),
                    Division = table.Column<int>(type: "integer", nullable: false),
                    VoidedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    VoidedByUserId = table.Column<Guid>(type: "uuid", nullable: true),
                    Date = table.Column<DateOnly>(type: "date", nullable: true),
                    StartTime = table.Column<TimeOnly>(type: "time without time zone", nullable: true),
                    Court = table.Column<string>(type: "character varying(50)", maxLength: 50, nullable: true),
                    DateSetById = table.Column<Guid>(type: "uuid", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Games", x => x.Id);
                    table.UniqueConstraint("AK_Games_LeagueId_Id", x => new { x.LeagueId, x.Id });
                    table.ForeignKey(
                        name: "FK_Games_Players_DateSetById",
                        column: x => x.DateSetById,
                        principalTable: "Players",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "FK_Games_Stages_LeagueId_StageId",
                        columns: x => new { x.LeagueId, x.StageId },
                        principalTable: "Stages",
                        principalColumns: new[] { "LeagueId", "Id" },
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_Games_Users_VoidedByUserId",
                        column: x => x.VoidedByUserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "TieMarks",
                columns: table => new
                {
                    StageId = table.Column<Guid>(type: "uuid", nullable: false),
                    Division = table.Column<int>(type: "integer", nullable: false),
                    Place = table.Column<int>(type: "integer", nullable: false),
                    LeagueId = table.Column<Guid>(type: "uuid", nullable: false),
                    Group = table.Column<Guid[]>(type: "uuid[]", nullable: false),
                    TeamId = table.Column<Guid>(type: "uuid", nullable: false),
                    MarkedById = table.Column<Guid>(type: "uuid", nullable: true),
                    MarkedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TieMarks", x => new { x.StageId, x.Division, x.Place });
                    table.ForeignKey(
                        name: "FK_TieMarks_Players_MarkedById",
                        column: x => x.MarkedById,
                        principalTable: "Players",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "FK_TieMarks_Stages_StageId",
                        column: x => x.StageId,
                        principalTable: "Stages",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "LadderPlaces",
                columns: table => new
                {
                    StageId = table.Column<Guid>(type: "uuid", nullable: false),
                    Position = table.Column<int>(type: "integer", nullable: false),
                    Division = table.Column<int>(type: "integer", nullable: false),
                    LeagueId = table.Column<Guid>(type: "uuid", nullable: false),
                    TeamId = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_LadderPlaces", x => new { x.StageId, x.Position });
                    table.ForeignKey(
                        name: "FK_LadderPlaces_Stages_LeagueId_StageId",
                        columns: x => new { x.LeagueId, x.StageId },
                        principalTable: "Stages",
                        principalColumns: new[] { "LeagueId", "Id" },
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_LadderPlaces_Teams_LeagueId_TeamId",
                        columns: x => new { x.LeagueId, x.TeamId },
                        principalTable: "Teams",
                        principalColumns: new[] { "LeagueId", "Id" });
                });

            migrationBuilder.CreateTable(
                name: "LeagueParticipants",
                columns: table => new
                {
                    LeagueId = table.Column<Guid>(type: "uuid", nullable: false),
                    PlayerId = table.Column<Guid>(type: "uuid", nullable: false),
                    JoinedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    TeamId = table.Column<Guid>(type: "uuid", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_LeagueParticipants", x => new { x.LeagueId, x.PlayerId });
                    table.ForeignKey(
                        name: "FK_LeagueParticipants_Leagues_LeagueId",
                        column: x => x.LeagueId,
                        principalTable: "Leagues",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_LeagueParticipants_Players_PlayerId",
                        column: x => x.PlayerId,
                        principalTable: "Players",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_LeagueParticipants_Teams_LeagueId_TeamId",
                        columns: x => new { x.LeagueId, x.TeamId },
                        principalTable: "Teams",
                        principalColumns: new[] { "LeagueId", "Id" });
                });

            migrationBuilder.CreateTable(
                name: "WithdrawalRequests",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    LeagueId = table.Column<Guid>(type: "uuid", nullable: false),
                    TeamId = table.Column<Guid>(type: "uuid", nullable: false),
                    PlayerId = table.Column<Guid>(type: "uuid", nullable: true),
                    RequestedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    Status = table.Column<int>(type: "integer", nullable: false),
                    DecidedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    DecidedByUserId = table.Column<Guid>(type: "uuid", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WithdrawalRequests", x => x.Id);
                    table.ForeignKey(
                        name: "FK_WithdrawalRequests_Players_PlayerId",
                        column: x => x.PlayerId,
                        principalTable: "Players",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_WithdrawalRequests_Teams_TeamId",
                        column: x => x.TeamId,
                        principalTable: "Teams",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_WithdrawalRequests_Users_DecidedByUserId",
                        column: x => x.DecidedByUserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                });

            migrationBuilder.CreateTable(
                name: "SocialDraws",
                columns: table => new
                {
                    SocialId = table.Column<Guid>(type: "uuid", nullable: false),
                    Date = table.Column<DateOnly>(type: "date", nullable: false),
                    Format = table.Column<int>(type: "integer", nullable: false),
                    RiverStart = table.Column<int>(type: "integer", nullable: true),
                    Rounds = table.Column<int>(type: "integer", nullable: false),
                    Courts = table.Column<int>(type: "integer", nullable: false),
                    Singles = table.Column<int>(type: "integer", nullable: false),
                    DoublesCourts = table.Column<int>(type: "integer", nullable: false),
                    SinglesCourts = table.Column<int>(type: "integer", nullable: false),
                    Seed = table.Column<int>(type: "integer", nullable: false),
                    MadeAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SocialDraws", x => new { x.SocialId, x.Date });
                    table.ForeignKey(
                        name: "FK_SocialDraws_SocialSessions_SocialId_Date",
                        columns: x => new { x.SocialId, x.Date },
                        principalTable: "SocialSessions",
                        principalColumns: new[] { "SocialId", "Date" },
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "SocialReplies",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    SocialId = table.Column<Guid>(type: "uuid", nullable: false),
                    Date = table.Column<DateOnly>(type: "date", nullable: false),
                    PlayerId = table.Column<Guid>(type: "uuid", nullable: true),
                    GuestName = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: true),
                    GuestLevel = table.Column<int>(type: "integer", nullable: true),
                    Answer = table.Column<int>(type: "integer", nullable: false),
                    HappyToPlaySingles = table.Column<bool>(type: "boolean", nullable: false),
                    Position = table.Column<int>(type: "integer", nullable: false),
                    RepliedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SocialReplies", x => x.Id);
                    table.CheckConstraint("CK_SocialReplies_Guest", "(\"PlayerId\" IS NOT NULL OR \"Answer\" = 1) AND (\"PlayerId\" IS NULL OR (\"GuestName\" IS NULL AND \"GuestLevel\" IS NULL))");
                    table.CheckConstraint("CK_SocialReplies_GuestLevel", "\"GuestLevel\" IS NULL OR \"GuestLevel\" BETWEEN 1 AND 5");
                    table.ForeignKey(
                        name: "FK_SocialReplies_Players_PlayerId",
                        column: x => x.PlayerId,
                        principalTable: "Players",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_SocialReplies_SocialSessions_SocialId_Date",
                        columns: x => new { x.SocialId, x.Date },
                        principalTable: "SocialSessions",
                        principalColumns: new[] { "SocialId", "Date" },
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "LevelChanges",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    PlayerId = table.Column<Guid>(type: "uuid", nullable: false),
                    ClubId = table.Column<Guid>(type: "uuid", nullable: false),
                    Level = table.Column<int>(type: "integer", nullable: true),
                    ChangedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_LevelChanges", x => x.Id);
                    table.CheckConstraint("CK_LevelChanges_Level", "\"Level\" IS NULL OR \"Level\" BETWEEN 1 AND 5");
                    table.ForeignKey(
                        name: "FK_LevelChanges_ClubMemberships_PlayerId_ClubId",
                        columns: x => new { x.PlayerId, x.ClubId },
                        principalTable: "ClubMemberships",
                        principalColumns: new[] { "PlayerId", "ClubId" },
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "GameSides",
                columns: table => new
                {
                    GameId = table.Column<Guid>(type: "uuid", nullable: false),
                    TeamId = table.Column<Guid>(type: "uuid", nullable: false),
                    Side = table.Column<int>(type: "integer", nullable: false),
                    LeagueId = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_GameSides", x => new { x.GameId, x.TeamId });
                    table.CheckConstraint("CK_GameSides_Side", "\"Side\" IN (1, 2)");
                    table.ForeignKey(
                        name: "FK_GameSides_Games_LeagueId_GameId",
                        columns: x => new { x.LeagueId, x.GameId },
                        principalTable: "Games",
                        principalColumns: new[] { "LeagueId", "Id" },
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_GameSides_Teams_LeagueId_TeamId",
                        columns: x => new { x.LeagueId, x.TeamId },
                        principalTable: "Teams",
                        principalColumns: new[] { "LeagueId", "Id" });
                });

            migrationBuilder.CreateTable(
                name: "GamesPlayed",
                columns: table => new
                {
                    GameId = table.Column<Guid>(type: "uuid", nullable: false),
                    PlayerId = table.Column<Guid>(type: "uuid", nullable: false),
                    LeagueId = table.Column<Guid>(type: "uuid", nullable: false),
                    Side = table.Column<int>(type: "integer", nullable: false),
                    TeamId = table.Column<Guid>(type: "uuid", nullable: false),
                    ReplacedPlayerId = table.Column<Guid>(type: "uuid", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_GamesPlayed", x => new { x.GameId, x.PlayerId });
                    table.CheckConstraint("CK_GamesPlayed_Side", "\"Side\" IN (1, 2)");
                    table.ForeignKey(
                        name: "FK_GamesPlayed_Games_LeagueId_GameId",
                        columns: x => new { x.LeagueId, x.GameId },
                        principalTable: "Games",
                        principalColumns: new[] { "LeagueId", "Id" },
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_GamesPlayed_Players_PlayerId",
                        column: x => x.PlayerId,
                        principalTable: "Players",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_GamesPlayed_Players_ReplacedPlayerId",
                        column: x => x.ReplacedPlayerId,
                        principalTable: "Players",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_GamesPlayed_Teams_LeagueId_TeamId",
                        columns: x => new { x.LeagueId, x.TeamId },
                        principalTable: "Teams",
                        principalColumns: new[] { "LeagueId", "Id" });
                });

            migrationBuilder.CreateTable(
                name: "GameSubstitutes",
                columns: table => new
                {
                    GameId = table.Column<Guid>(type: "uuid", nullable: false),
                    ReplacedPlayerId = table.Column<Guid>(type: "uuid", nullable: false),
                    LeagueId = table.Column<Guid>(type: "uuid", nullable: false),
                    SubstitutePlayerId = table.Column<Guid>(type: "uuid", nullable: false),
                    NamedByPlayerId = table.Column<Guid>(type: "uuid", nullable: true),
                    NamedByUserId = table.Column<Guid>(type: "uuid", nullable: true),
                    NamedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_GameSubstitutes", x => new { x.GameId, x.ReplacedPlayerId });
                    table.ForeignKey(
                        name: "FK_GameSubstitutes_Games_LeagueId_GameId",
                        columns: x => new { x.LeagueId, x.GameId },
                        principalTable: "Games",
                        principalColumns: new[] { "LeagueId", "Id" },
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_GameSubstitutes_Players_NamedByPlayerId",
                        column: x => x.NamedByPlayerId,
                        principalTable: "Players",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_GameSubstitutes_Players_ReplacedPlayerId",
                        column: x => x.ReplacedPlayerId,
                        principalTable: "Players",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_GameSubstitutes_Players_SubstitutePlayerId",
                        column: x => x.SubstitutePlayerId,
                        principalTable: "Players",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_GameSubstitutes_Users_NamedByUserId",
                        column: x => x.NamedByUserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "ScoreChanges",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    LeagueId = table.Column<Guid>(type: "uuid", nullable: false),
                    GameId = table.Column<Guid>(type: "uuid", nullable: false),
                    Kind = table.Column<int>(type: "integer", nullable: false),
                    At = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    ByUserId = table.Column<Guid>(type: "uuid", nullable: true),
                    ByPlayerId = table.Column<Guid>(type: "uuid", nullable: true),
                    After = table.Column<string>(type: "jsonb", nullable: false),
                    Before = table.Column<string>(type: "jsonb", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ScoreChanges", x => x.Id);
                    table.ForeignKey(
                        name: "FK_ScoreChanges_Games_LeagueId_GameId",
                        columns: x => new { x.LeagueId, x.GameId },
                        principalTable: "Games",
                        principalColumns: new[] { "LeagueId", "Id" },
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_ScoreChanges_Players_ByPlayerId",
                        column: x => x.ByPlayerId,
                        principalTable: "Players",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_ScoreChanges_Users_ByUserId",
                        column: x => x.ByUserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "Scores",
                columns: table => new
                {
                    GameId = table.Column<Guid>(type: "uuid", nullable: false),
                    LeagueId = table.Column<Guid>(type: "uuid", nullable: false),
                    PlayedOn = table.Column<DateOnly>(type: "date", nullable: false),
                    Winner = table.Column<int>(type: "integer", nullable: false),
                    Retired = table.Column<bool>(type: "boolean", nullable: false),
                    SubmittedById = table.Column<Guid>(type: "uuid", nullable: true),
                    SubmittedByUserId = table.Column<Guid>(type: "uuid", nullable: true),
                    SubmittedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    Sets = table.Column<string>(type: "jsonb", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Scores", x => x.GameId);
                    table.CheckConstraint("CK_Scores_Winner", "\"Winner\" IN (1, 2)");
                    table.ForeignKey(
                        name: "FK_Scores_Games_LeagueId_GameId",
                        columns: x => new { x.LeagueId, x.GameId },
                        principalTable: "Games",
                        principalColumns: new[] { "LeagueId", "Id" },
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_Scores_Players_SubmittedById",
                        column: x => x.SubmittedById,
                        principalTable: "Players",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_Scores_Users_SubmittedByUserId",
                        column: x => x.SubmittedByUserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "SocialGames",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    SocialId = table.Column<Guid>(type: "uuid", nullable: false),
                    Date = table.Column<DateOnly>(type: "date", nullable: false),
                    Round = table.Column<int>(type: "integer", nullable: false),
                    Court = table.Column<int>(type: "integer", nullable: false),
                    Side1First = table.Column<int>(type: "integer", nullable: false),
                    Side1Second = table.Column<int>(type: "integer", nullable: true),
                    Side2First = table.Column<int>(type: "integer", nullable: false),
                    Side2Second = table.Column<int>(type: "integer", nullable: true),
                    Side1Games = table.Column<int>(type: "integer", nullable: true),
                    Side2Games = table.Column<int>(type: "integer", nullable: true),
                    ScoredAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SocialGames", x => x.Id);
                    table.CheckConstraint("CK_SocialGames_Score", "(\"Side1Games\" IS NULL) = (\"Side2Games\" IS NULL) AND (\"Side1Games\" IS NULL) = (\"ScoredAt\" IS NULL) AND (\"Side1Games\" IS NULL OR (\"Side1Games\" BETWEEN 0 AND 99 AND \"Side2Games\" BETWEEN 0 AND 99))");
                    table.CheckConstraint("CK_SocialGames_Sides", "(\"Side1Second\" IS NULL) = (\"Side2Second\" IS NULL)");
                    table.ForeignKey(
                        name: "FK_SocialGames_SocialDraws_SocialId_Date",
                        columns: x => new { x.SocialId, x.Date },
                        principalTable: "SocialDraws",
                        principalColumns: new[] { "SocialId", "Date" },
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "SocialDrawPlaces",
                columns: table => new
                {
                    SocialId = table.Column<Guid>(type: "uuid", nullable: false),
                    Date = table.Column<DateOnly>(type: "date", nullable: false),
                    Place = table.Column<int>(type: "integer", nullable: false),
                    EntryId = table.Column<Guid>(type: "uuid", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SocialDrawPlaces", x => new { x.SocialId, x.Date, x.Place });
                    table.ForeignKey(
                        name: "FK_SocialDrawPlaces_SocialDraws_SocialId_Date",
                        columns: x => new { x.SocialId, x.Date },
                        principalTable: "SocialDraws",
                        principalColumns: new[] { "SocialId", "Date" },
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_SocialDrawPlaces_SocialReplies_EntryId",
                        column: x => x.EntryId,
                        principalTable: "SocialReplies",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                });

            migrationBuilder.CreateTable(
                name: "SocialRoundPlaces",
                columns: table => new
                {
                    SocialId = table.Column<Guid>(type: "uuid", nullable: false),
                    Date = table.Column<DateOnly>(type: "date", nullable: false),
                    Round = table.Column<int>(type: "integer", nullable: false),
                    Place = table.Column<int>(type: "integer", nullable: false),
                    EntryId = table.Column<Guid>(type: "uuid", nullable: true),
                    PlayerId = table.Column<Guid>(type: "uuid", nullable: true),
                    GuestName = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SocialRoundPlaces", x => new { x.SocialId, x.Date, x.Round, x.Place });
                    table.CheckConstraint("CK_SocialRoundPlaces_Guest", "(\"PlayerId\" IS NULL OR \"GuestName\" IS NULL)");
                    table.ForeignKey(
                        name: "FK_SocialRoundPlaces_Players_PlayerId",
                        column: x => x.PlayerId,
                        principalTable: "Players",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_SocialRoundPlaces_SocialDraws_SocialId_Date",
                        columns: x => new { x.SocialId, x.Date },
                        principalTable: "SocialDraws",
                        principalColumns: new[] { "SocialId", "Date" },
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_SocialRoundPlaces_SocialReplies_EntryId",
                        column: x => x.EntryId,
                        principalTable: "SocialReplies",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                });

            migrationBuilder.CreateIndex(
                name: "IX_AvailableDays_PlayerId",
                table: "AvailableDays",
                column: "PlayerId");

            migrationBuilder.CreateIndex(
                name: "IX_ClubInvites_ClubId_Email",
                table: "ClubInvites",
                columns: new[] { "ClubId", "Email" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_ClubInvites_Email",
                table: "ClubInvites",
                column: "Email");

            migrationBuilder.CreateIndex(
                name: "IX_ClubMemberships_ClubId",
                table: "ClubMemberships",
                column: "ClubId");

            migrationBuilder.CreateIndex(
                name: "IX_ClubRoles_UserId",
                table: "ClubRoles",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_Clubs_JoinCode",
                table: "Clubs",
                column: "JoinCode",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_CourtClosures_CourtId",
                table: "CourtClosures",
                column: "CourtId");

            migrationBuilder.CreateIndex(
                name: "IX_Courts_ClubId_Number",
                table: "Courts",
                columns: new[] { "ClubId", "Number" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_ExternalLogins_Provider_Subject",
                table: "ExternalLogins",
                columns: new[] { "Provider", "Subject" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_ExternalLogins_UserId",
                table: "ExternalLogins",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_Games_DateSetById",
                table: "Games",
                column: "DateSetById");

            migrationBuilder.CreateIndex(
                name: "IX_Games_LeagueId_StageId",
                table: "Games",
                columns: new[] { "LeagueId", "StageId" });

            migrationBuilder.CreateIndex(
                name: "IX_Games_StageId_Division",
                table: "Games",
                columns: new[] { "StageId", "Division" });

            migrationBuilder.CreateIndex(
                name: "IX_Games_VoidedByUserId",
                table: "Games",
                column: "VoidedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_GameSides_GameId_Side",
                table: "GameSides",
                columns: new[] { "GameId", "Side" });

            migrationBuilder.CreateIndex(
                name: "IX_GameSides_LeagueId_GameId",
                table: "GameSides",
                columns: new[] { "LeagueId", "GameId" });

            migrationBuilder.CreateIndex(
                name: "IX_GameSides_LeagueId_TeamId",
                table: "GameSides",
                columns: new[] { "LeagueId", "TeamId" });

            migrationBuilder.CreateIndex(
                name: "IX_GamesPlayed_LeagueId_GameId",
                table: "GamesPlayed",
                columns: new[] { "LeagueId", "GameId" });

            migrationBuilder.CreateIndex(
                name: "IX_GamesPlayed_LeagueId_TeamId",
                table: "GamesPlayed",
                columns: new[] { "LeagueId", "TeamId" });

            migrationBuilder.CreateIndex(
                name: "IX_GamesPlayed_PlayerId",
                table: "GamesPlayed",
                column: "PlayerId");

            migrationBuilder.CreateIndex(
                name: "IX_GamesPlayed_ReplacedPlayerId",
                table: "GamesPlayed",
                column: "ReplacedPlayerId");

            migrationBuilder.CreateIndex(
                name: "IX_GameSubstitutes_GameId_SubstitutePlayerId",
                table: "GameSubstitutes",
                columns: new[] { "GameId", "SubstitutePlayerId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_GameSubstitutes_LeagueId_GameId",
                table: "GameSubstitutes",
                columns: new[] { "LeagueId", "GameId" });

            migrationBuilder.CreateIndex(
                name: "IX_GameSubstitutes_NamedByPlayerId",
                table: "GameSubstitutes",
                column: "NamedByPlayerId");

            migrationBuilder.CreateIndex(
                name: "IX_GameSubstitutes_NamedByUserId",
                table: "GameSubstitutes",
                column: "NamedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_GameSubstitutes_ReplacedPlayerId",
                table: "GameSubstitutes",
                column: "ReplacedPlayerId");

            migrationBuilder.CreateIndex(
                name: "IX_GameSubstitutes_SubstitutePlayerId",
                table: "GameSubstitutes",
                column: "SubstitutePlayerId");

            migrationBuilder.CreateIndex(
                name: "IX_LadderPlaces_LeagueId_StageId",
                table: "LadderPlaces",
                columns: new[] { "LeagueId", "StageId" });

            migrationBuilder.CreateIndex(
                name: "IX_LadderPlaces_LeagueId_TeamId",
                table: "LadderPlaces",
                columns: new[] { "LeagueId", "TeamId" });

            migrationBuilder.CreateIndex(
                name: "IX_LadderPlaces_StageId_TeamId",
                table: "LadderPlaces",
                columns: new[] { "StageId", "TeamId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_LeagueJoinRequests_PartnerId",
                table: "LeagueJoinRequests",
                column: "PartnerId");

            migrationBuilder.CreateIndex(
                name: "IX_LeagueJoinRequests_PlayerId",
                table: "LeagueJoinRequests",
                column: "PlayerId");

            migrationBuilder.CreateIndex(
                name: "IX_LeagueManagers_UserId",
                table: "LeagueManagers",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_LeagueParticipants_LeagueId_TeamId",
                table: "LeagueParticipants",
                columns: new[] { "LeagueId", "TeamId" });

            migrationBuilder.CreateIndex(
                name: "IX_LeagueParticipants_PlayerId",
                table: "LeagueParticipants",
                column: "PlayerId");

            migrationBuilder.CreateIndex(
                name: "IX_Leagues_ClubId",
                table: "Leagues",
                column: "ClubId");

            migrationBuilder.CreateIndex(
                name: "IX_LevelChanges_ClubId_ChangedAt",
                table: "LevelChanges",
                columns: new[] { "ClubId", "ChangedAt" });

            migrationBuilder.CreateIndex(
                name: "IX_LevelChanges_PlayerId_ClubId",
                table: "LevelChanges",
                columns: new[] { "PlayerId", "ClubId" });

            migrationBuilder.CreateIndex(
                name: "IX_MagicLinkTokens_Email",
                table: "MagicLinkTokens",
                column: "Email");

            migrationBuilder.CreateIndex(
                name: "IX_MagicLinkTokens_TokenHash",
                table: "MagicLinkTokens",
                column: "TokenHash",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Players_UserId",
                table: "Players",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_ScoreChanges_ByPlayerId",
                table: "ScoreChanges",
                column: "ByPlayerId");

            migrationBuilder.CreateIndex(
                name: "IX_ScoreChanges_ByUserId",
                table: "ScoreChanges",
                column: "ByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_ScoreChanges_LeagueId_GameId",
                table: "ScoreChanges",
                columns: new[] { "LeagueId", "GameId" });

            migrationBuilder.CreateIndex(
                name: "IX_Scores_LeagueId_GameId",
                table: "Scores",
                columns: new[] { "LeagueId", "GameId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Scores_SubmittedById",
                table: "Scores",
                column: "SubmittedById");

            migrationBuilder.CreateIndex(
                name: "IX_Scores_SubmittedByUserId",
                table: "Scores",
                column: "SubmittedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_SessionTokens_TokenHash",
                table: "SessionTokens",
                column: "TokenHash",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_SessionTokens_UserId",
                table: "SessionTokens",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_SocialDrawPlaces_EntryId",
                table: "SocialDrawPlaces",
                column: "EntryId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_SocialGames_SocialId_Date_Round_Court",
                table: "SocialGames",
                columns: new[] { "SocialId", "Date", "Round", "Court" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_SocialInvitations_PlayerId",
                table: "SocialInvitations",
                column: "PlayerId");

            migrationBuilder.CreateIndex(
                name: "IX_SocialManagers_UserId",
                table: "SocialManagers",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_SocialReplies_PlayerId",
                table: "SocialReplies",
                column: "PlayerId");

            migrationBuilder.CreateIndex(
                name: "IX_SocialReplies_SocialId_Date_PlayerId",
                table: "SocialReplies",
                columns: new[] { "SocialId", "Date", "PlayerId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_SocialRoundPlaces_EntryId",
                table: "SocialRoundPlaces",
                column: "EntryId");

            migrationBuilder.CreateIndex(
                name: "IX_SocialRoundPlaces_PlayerId",
                table: "SocialRoundPlaces",
                column: "PlayerId");

            migrationBuilder.CreateIndex(
                name: "IX_Socials_ClubId",
                table: "Socials",
                column: "ClubId");

            migrationBuilder.CreateIndex(
                name: "IX_Stages_LeagueId_Number",
                table: "Stages",
                columns: new[] { "LeagueId", "Number" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_TieMarks_MarkedById",
                table: "TieMarks",
                column: "MarkedById");

            migrationBuilder.CreateIndex(
                name: "IX_Users_Email",
                table: "Users",
                column: "Email",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_WithdrawalRequests_DecidedByUserId",
                table: "WithdrawalRequests",
                column: "DecidedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_WithdrawalRequests_LeagueId",
                table: "WithdrawalRequests",
                column: "LeagueId");

            migrationBuilder.CreateIndex(
                name: "IX_WithdrawalRequests_PlayerId",
                table: "WithdrawalRequests",
                column: "PlayerId");

            migrationBuilder.CreateIndex(
                name: "IX_WithdrawalRequests_TeamId",
                table: "WithdrawalRequests",
                column: "TeamId",
                unique: true,
                filter: "\"Status\" = 1");

            migrationBuilder.CreateIndex(
                name: "IX_WithdrawalRequests_TeamId_Status",
                table: "WithdrawalRequests",
                columns: new[] { "TeamId", "Status" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "AvailableDays");

            migrationBuilder.DropTable(
                name: "ClubInvites");

            migrationBuilder.DropTable(
                name: "ClubRoles");

            migrationBuilder.DropTable(
                name: "CourtClosures");

            migrationBuilder.DropTable(
                name: "DefaultTimes");

            migrationBuilder.DropTable(
                name: "ExternalLogins");

            migrationBuilder.DropTable(
                name: "GameSides");

            migrationBuilder.DropTable(
                name: "GamesPlayed");

            migrationBuilder.DropTable(
                name: "GameSubstitutes");

            migrationBuilder.DropTable(
                name: "LadderPlaces");

            migrationBuilder.DropTable(
                name: "LeagueJoinRequests");

            migrationBuilder.DropTable(
                name: "LeagueManagers");

            migrationBuilder.DropTable(
                name: "LeagueParticipants");

            migrationBuilder.DropTable(
                name: "LevelChanges");

            migrationBuilder.DropTable(
                name: "MagicLinkTokens");

            migrationBuilder.DropTable(
                name: "ScoreChanges");

            migrationBuilder.DropTable(
                name: "Scores");

            migrationBuilder.DropTable(
                name: "SessionTokens");

            migrationBuilder.DropTable(
                name: "SocialDrawPlaces");

            migrationBuilder.DropTable(
                name: "SocialGames");

            migrationBuilder.DropTable(
                name: "SocialInvitations");

            migrationBuilder.DropTable(
                name: "SocialManagers");

            migrationBuilder.DropTable(
                name: "SocialRoundPlaces");

            migrationBuilder.DropTable(
                name: "TieMarks");

            migrationBuilder.DropTable(
                name: "WithdrawalRequests");

            migrationBuilder.DropTable(
                name: "Courts");

            migrationBuilder.DropTable(
                name: "ClubMemberships");

            migrationBuilder.DropTable(
                name: "Games");

            migrationBuilder.DropTable(
                name: "SocialDraws");

            migrationBuilder.DropTable(
                name: "SocialReplies");

            migrationBuilder.DropTable(
                name: "Teams");

            migrationBuilder.DropTable(
                name: "Stages");

            migrationBuilder.DropTable(
                name: "Players");

            migrationBuilder.DropTable(
                name: "SocialSessions");

            migrationBuilder.DropTable(
                name: "Leagues");

            migrationBuilder.DropTable(
                name: "Users");

            migrationBuilder.DropTable(
                name: "Socials");

            migrationBuilder.DropTable(
                name: "Clubs");
        }
    }
}
