using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SocialTennis.Api.Migrations
{
    /// <inheritdoc />
    public partial class Follows : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "AnnouncedAt",
                table: "Socials",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "CoachingFollows",
                columns: table => new
                {
                    SessionId = table.Column<Guid>(type: "uuid", nullable: false),
                    PlayerId = table.Column<Guid>(type: "uuid", nullable: false),
                    ClubId = table.Column<Guid>(type: "uuid", nullable: false),
                    Following = table.Column<bool>(type: "boolean", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CoachingFollows", x => new { x.SessionId, x.PlayerId });
                    table.ForeignKey(
                        name: "FK_CoachingFollows_ClubMemberships_PlayerId_ClubId",
                        columns: x => new { x.PlayerId, x.ClubId },
                        principalTable: "ClubMemberships",
                        principalColumns: new[] { "PlayerId", "ClubId" },
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_CoachingFollows_CoachingSessions_SessionId",
                        column: x => x.SessionId,
                        principalTable: "CoachingSessions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "SocialFollows",
                columns: table => new
                {
                    SocialId = table.Column<Guid>(type: "uuid", nullable: false),
                    PlayerId = table.Column<Guid>(type: "uuid", nullable: false),
                    ClubId = table.Column<Guid>(type: "uuid", nullable: false),
                    Following = table.Column<bool>(type: "boolean", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SocialFollows", x => new { x.SocialId, x.PlayerId });
                    table.ForeignKey(
                        name: "FK_SocialFollows_ClubMemberships_PlayerId_ClubId",
                        columns: x => new { x.PlayerId, x.ClubId },
                        principalTable: "ClubMemberships",
                        principalColumns: new[] { "PlayerId", "ClubId" },
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_SocialFollows_Socials_SocialId",
                        column: x => x.SocialId,
                        principalTable: "Socials",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_CoachingFollows_PlayerId_ClubId",
                table: "CoachingFollows",
                columns: new[] { "PlayerId", "ClubId" });

            migrationBuilder.CreateIndex(
                name: "IX_SocialFollows_PlayerId_ClubId",
                table: "SocialFollows",
                columns: new[] { "PlayerId", "ClubId" });

            // An invitation follows, and a switch turned off is an unfollow. SocialMutes itself stays, unused: the version
            // before reads it until this one has started, so a later migration drops it.
            migrationBuilder.Sql("""
                INSERT INTO "SocialFollows" ("SocialId", "PlayerId", "ClubId", "Following")
                SELECT s."Id", m."PlayerId", m."ClubId", mute."UserId" IS NULL
                FROM "Socials" s
                JOIN "ClubMemberships" m ON m."ClubId" = s."ClubId"
                JOIN "Players" p ON p."Id" = m."PlayerId"
                LEFT JOIN "SocialInvitations" i ON i."SocialId" = s."Id" AND i."PlayerId" = m."PlayerId"
                LEFT JOIN "SocialMutes" mute ON mute."SocialId" = s."Id" AND mute."UserId" = p."UserId"
                WHERE i."PlayerId" IS NOT NULL OR mute."UserId" IS NOT NULL
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "CoachingFollows");

            migrationBuilder.DropTable(
                name: "SocialFollows");

            migrationBuilder.DropColumn(
                name: "AnnouncedAt",
                table: "Socials");
        }
    }
}
