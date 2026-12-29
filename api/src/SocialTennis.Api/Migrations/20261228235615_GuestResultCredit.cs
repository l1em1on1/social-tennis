using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SocialTennis.Api.Migrations
{
    /// <inheritdoc />
    public partial class GuestResultCredit : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "CreditedPlayerId",
                table: "SocialRoundPlaces",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_SocialRoundPlaces_CreditedPlayerId",
                table: "SocialRoundPlaces",
                column: "CreditedPlayerId");

            migrationBuilder.CreateIndex(
                name: "IX_SocialRoundPlaces_SocialId_Date_Round_CreditedPlayerId",
                table: "SocialRoundPlaces",
                columns: new[] { "SocialId", "Date", "Round", "CreditedPlayerId" },
                unique: true,
                filter: "\"CreditedPlayerId\" IS NOT NULL");

            migrationBuilder.AddCheckConstraint(
                name: "CK_SocialRoundPlaces_Credit",
                table: "SocialRoundPlaces",
                sql: "(\"PlayerId\" IS NULL OR \"CreditedPlayerId\" IS NULL)");

            migrationBuilder.AddForeignKey(
                name: "FK_SocialRoundPlaces_Players_CreditedPlayerId",
                table: "SocialRoundPlaces",
                column: "CreditedPlayerId",
                principalTable: "Players",
                principalColumn: "Id",
                onDelete: ReferentialAction.SetNull);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_SocialRoundPlaces_Players_CreditedPlayerId",
                table: "SocialRoundPlaces");

            migrationBuilder.DropIndex(
                name: "IX_SocialRoundPlaces_CreditedPlayerId",
                table: "SocialRoundPlaces");

            migrationBuilder.DropIndex(
                name: "IX_SocialRoundPlaces_SocialId_Date_Round_CreditedPlayerId",
                table: "SocialRoundPlaces");

            migrationBuilder.DropCheckConstraint(
                name: "CK_SocialRoundPlaces_Credit",
                table: "SocialRoundPlaces");

            migrationBuilder.DropColumn(
                name: "CreditedPlayerId",
                table: "SocialRoundPlaces");
        }
    }
}
