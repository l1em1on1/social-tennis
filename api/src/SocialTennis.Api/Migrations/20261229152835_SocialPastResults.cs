using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SocialTennis.Api.Migrations
{
    /// <inheritdoc />
    public partial class SocialPastResults : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_PastResultsUploads_ClubId_Preview",
                table: "PastResultsUploads");

            migrationBuilder.DropIndex(
                name: "IX_PastResultsUploads_ClubId_Saved",
                table: "PastResultsUploads");

            migrationBuilder.AddColumn<Guid>(
                name: "SocialId",
                table: "PastResultsUploads",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_PastResultsUploads_ClubId_Preview",
                table: "PastResultsUploads",
                column: "ClubId",
                unique: true,
                filter: "\"SocialId\" IS NULL AND \"SavedAt\" IS NULL");

            migrationBuilder.CreateIndex(
                name: "IX_PastResultsUploads_ClubId_Saved",
                table: "PastResultsUploads",
                column: "ClubId",
                unique: true,
                filter: "\"SocialId\" IS NULL AND \"SavedAt\" IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_PastResultsUploads_SocialId_Preview",
                table: "PastResultsUploads",
                column: "SocialId",
                unique: true,
                filter: "\"SavedAt\" IS NULL");

            migrationBuilder.CreateIndex(
                name: "IX_PastResultsUploads_SocialId_Saved",
                table: "PastResultsUploads",
                column: "SocialId",
                unique: true,
                filter: "\"SavedAt\" IS NOT NULL");

            migrationBuilder.AddForeignKey(
                name: "FK_PastResultsUploads_Socials_SocialId",
                table: "PastResultsUploads",
                column: "SocialId",
                principalTable: "Socials",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_PastResultsUploads_Socials_SocialId",
                table: "PastResultsUploads");

            migrationBuilder.DropIndex(
                name: "IX_PastResultsUploads_ClubId_Preview",
                table: "PastResultsUploads");

            migrationBuilder.DropIndex(
                name: "IX_PastResultsUploads_ClubId_Saved",
                table: "PastResultsUploads");

            migrationBuilder.DropIndex(
                name: "IX_PastResultsUploads_SocialId_Preview",
                table: "PastResultsUploads");

            migrationBuilder.DropIndex(
                name: "IX_PastResultsUploads_SocialId_Saved",
                table: "PastResultsUploads");

            migrationBuilder.DropColumn(
                name: "SocialId",
                table: "PastResultsUploads");

            migrationBuilder.CreateIndex(
                name: "IX_PastResultsUploads_ClubId_Preview",
                table: "PastResultsUploads",
                column: "ClubId",
                unique: true,
                filter: "\"SavedAt\" IS NULL");

            migrationBuilder.CreateIndex(
                name: "IX_PastResultsUploads_ClubId_Saved",
                table: "PastResultsUploads",
                column: "ClubId",
                unique: true,
                filter: "\"SavedAt\" IS NOT NULL");
        }
    }
}
