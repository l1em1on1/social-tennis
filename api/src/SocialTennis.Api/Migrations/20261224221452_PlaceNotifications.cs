using System;
using System.Collections.Generic;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SocialTennis.Api.Migrations
{
    /// <inheritdoc />
    public partial class PlaceNotifications : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_UserNotifications_UserId_GameId_SocialId_PlayerId_WeekDate_~",
                table: "UserNotifications");

            migrationBuilder.AddColumn<List<Guid>>(
                name: "PlacePlayerIds",
                table: "UserNotifications",
                type: "uuid[]",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "TakenOffPlayerId",
                table: "UserNotifications",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_UserNotifications_UserId_GameId_SocialId_PlayerId_WeekDate_~",
                table: "UserNotifications",
                columns: new[] { "UserId", "GameId", "SocialId", "PlayerId", "WeekDate", "ClubId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_UserNotifications_UserId_GameId_SocialId_PlayerId_WeekDate~1",
                table: "UserNotifications",
                columns: new[] { "UserId", "GameId", "SocialId", "PlayerId", "WeekDate", "ClubId", "TakenOffPlayerId" },
                unique: true)
                .Annotation("Npgsql:NullsDistinct", false);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_UserNotifications_UserId_GameId_SocialId_PlayerId_WeekDate_~",
                table: "UserNotifications");

            migrationBuilder.DropIndex(
                name: "IX_UserNotifications_UserId_GameId_SocialId_PlayerId_WeekDate~1",
                table: "UserNotifications");

            migrationBuilder.DropColumn(
                name: "PlacePlayerIds",
                table: "UserNotifications");

            migrationBuilder.DropColumn(
                name: "TakenOffPlayerId",
                table: "UserNotifications");

            migrationBuilder.CreateIndex(
                name: "IX_UserNotifications_UserId_GameId_SocialId_PlayerId_WeekDate_~",
                table: "UserNotifications",
                columns: new[] { "UserId", "GameId", "SocialId", "PlayerId", "WeekDate", "ClubId" },
                unique: true)
                .Annotation("Npgsql:NullsDistinct", false);
        }
    }
}
