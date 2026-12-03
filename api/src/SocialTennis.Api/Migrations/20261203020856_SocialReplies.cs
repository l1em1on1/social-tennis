using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SocialTennis.Api.Migrations
{
    /// <inheritdoc />
    public partial class SocialReplies : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "SocialReplies",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    SocialId = table.Column<Guid>(type: "uuid", nullable: false),
                    Date = table.Column<DateOnly>(type: "date", nullable: false),
                    PlayerId = table.Column<Guid>(type: "uuid", nullable: true),
                    GuestName = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: true),
                    GuestRating = table.Column<int>(type: "integer", nullable: true),
                    Answer = table.Column<int>(type: "integer", nullable: false),
                    HappyToPlaySingles = table.Column<bool>(type: "boolean", nullable: false),
                    Position = table.Column<int>(type: "integer", nullable: false),
                    RepliedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SocialReplies", x => x.Id);
                    table.CheckConstraint("CK_SocialReplies_Guest", "(\"PlayerId\" IS NULL) = (\"GuestRating\" IS NOT NULL) AND (\"PlayerId\" IS NOT NULL OR \"Answer\" = 1) AND (\"PlayerId\" IS NULL OR \"GuestName\" IS NULL)");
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

            migrationBuilder.CreateIndex(
                name: "IX_SocialReplies_PlayerId",
                table: "SocialReplies",
                column: "PlayerId");

            migrationBuilder.CreateIndex(
                name: "IX_SocialReplies_SocialId_Date_PlayerId",
                table: "SocialReplies",
                columns: new[] { "SocialId", "Date", "PlayerId" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "SocialReplies");
        }
    }
}
