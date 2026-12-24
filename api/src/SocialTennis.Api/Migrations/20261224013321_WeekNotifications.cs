using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SocialTennis.Api.Migrations
{
    /// <inheritdoc />
    public partial class WeekNotifications : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_UserNotifications_UserId_GameId_SocialId_PlayerId",
                table: "UserNotifications");

            migrationBuilder.AddColumn<DateOnly>(
                name: "WeekDate",
                table: "UserNotifications",
                type: "date",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_UserNotifications_SocialId_WeekDate",
                table: "UserNotifications",
                columns: new[] { "SocialId", "WeekDate" });

            migrationBuilder.CreateIndex(
                name: "IX_UserNotifications_UserId_GameId_SocialId_PlayerId",
                table: "UserNotifications",
                columns: new[] { "UserId", "GameId", "SocialId", "PlayerId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_UserNotifications_UserId_GameId_SocialId_PlayerId_WeekDate",
                table: "UserNotifications",
                columns: new[] { "UserId", "GameId", "SocialId", "PlayerId", "WeekDate" },
                unique: true)
                .Annotation("Npgsql:NullsDistinct", false);

            migrationBuilder.AddForeignKey(
                name: "FK_UserNotifications_SocialSessions_SocialId_WeekDate",
                table: "UserNotifications",
                columns: new[] { "SocialId", "WeekDate" },
                principalTable: "SocialSessions",
                principalColumns: new[] { "SocialId", "Date" },
                onDelete: ReferentialAction.Cascade);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_UserNotifications_SocialSessions_SocialId_WeekDate",
                table: "UserNotifications");

            migrationBuilder.DropIndex(
                name: "IX_UserNotifications_SocialId_WeekDate",
                table: "UserNotifications");

            migrationBuilder.DropIndex(
                name: "IX_UserNotifications_UserId_GameId_SocialId_PlayerId",
                table: "UserNotifications");

            migrationBuilder.DropIndex(
                name: "IX_UserNotifications_UserId_GameId_SocialId_PlayerId_WeekDate",
                table: "UserNotifications");

            migrationBuilder.DropColumn(
                name: "WeekDate",
                table: "UserNotifications");

            migrationBuilder.CreateIndex(
                name: "IX_UserNotifications_UserId_GameId_SocialId_PlayerId",
                table: "UserNotifications",
                columns: new[] { "UserId", "GameId", "SocialId", "PlayerId" },
                unique: true)
                .Annotation("Npgsql:NullsDistinct", false);
        }
    }
}
