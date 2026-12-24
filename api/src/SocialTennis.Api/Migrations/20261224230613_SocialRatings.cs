using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SocialTennis.Api.Migrations
{
    /// <inheritdoc />
    public partial class SocialRatings : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "SocialRatings",
                columns: table => new
                {
                    SocialId = table.Column<Guid>(type: "uuid", nullable: false),
                    PlayerId = table.Column<Guid>(type: "uuid", nullable: false),
                    ClubId = table.Column<Guid>(type: "uuid", nullable: false),
                    Rating = table.Column<int>(type: "integer", nullable: false),
                    Games = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SocialRatings", x => new { x.SocialId, x.PlayerId });
                    table.ForeignKey(
                        name: "FK_SocialRatings_ClubMemberships_PlayerId_ClubId",
                        columns: x => new { x.PlayerId, x.ClubId },
                        principalTable: "ClubMemberships",
                        principalColumns: new[] { "PlayerId", "ClubId" },
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_SocialRatings_Socials_SocialId",
                        column: x => x.SocialId,
                        principalTable: "Socials",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_SocialRatings_ClubId",
                table: "SocialRatings",
                column: "ClubId");

            migrationBuilder.CreateIndex(
                name: "IX_SocialRatings_PlayerId_ClubId",
                table: "SocialRatings",
                columns: new[] { "PlayerId", "ClubId" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "SocialRatings");
        }
    }
}
