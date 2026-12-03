using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SocialTennis.Api.Migrations
{
    /// <inheritdoc />
    public partial class SocialDraws : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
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
                    Side2Second = table.Column<int>(type: "integer", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SocialGames", x => x.Id);
                    table.CheckConstraint("CK_SocialGames_Sides", "(\"Side1Second\" IS NULL) = (\"Side2Second\" IS NULL)");
                    table.ForeignKey(
                        name: "FK_SocialGames_SocialDraws_SocialId_Date",
                        columns: x => new { x.SocialId, x.Date },
                        principalTable: "SocialDraws",
                        principalColumns: new[] { "SocialId", "Date" },
                        onDelete: ReferentialAction.Cascade);
                });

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
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "SocialDrawPlaces");

            migrationBuilder.DropTable(
                name: "SocialGames");

            migrationBuilder.DropTable(
                name: "SocialDraws");
        }
    }
}
