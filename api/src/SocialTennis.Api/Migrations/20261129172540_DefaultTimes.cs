using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SocialTennis.Api.Migrations
{
    /// <inheritdoc />
    public partial class DefaultTimes : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // #276 (owner, 2026-11-29): only a picked day is free, and default times set the time of one,
            // never which days. A usual week said which weekdays a Player was free, so it goes, as does a
            // day marked not free: neither means anything now, and neither could be set on screen. The
            // other days, picked before as free, keep NotFree = false, which as AnyTime = false is "the
            // default": any time for a Player with no default times, as they were.
            migrationBuilder.Sql("""DELETE FROM "AvailableDays" WHERE "NotFree";""");

            migrationBuilder.DropTable(
                name: "UsualDays");

            migrationBuilder.DropCheckConstraint(
                name: "CK_AvailableDays_NotFree",
                table: "AvailableDays");

            migrationBuilder.RenameColumn(
                name: "NotFree",
                table: "AvailableDays",
                newName: "AnyTime");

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

            migrationBuilder.AddCheckConstraint(
                name: "CK_AvailableDays_AnyTime",
                table: "AvailableDays",
                sql: "NOT \"AnyTime\" OR \"From\" IS NULL");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "DefaultTimes");

            migrationBuilder.DropCheckConstraint(
                name: "CK_AvailableDays_AnyTime",
                table: "AvailableDays");

            // Before #276 part 2 a day with no window was free any time, and NotFree = true meant not free:
            // an "any time" day must become false, not "not free", when its column goes back to NotFree.
            migrationBuilder.Sql("""UPDATE "AvailableDays" SET "AnyTime" = false WHERE "AnyTime";""");

            migrationBuilder.RenameColumn(
                name: "AnyTime",
                table: "AvailableDays",
                newName: "NotFree");

            migrationBuilder.CreateTable(
                name: "UsualDays",
                columns: table => new
                {
                    PlayerId = table.Column<Guid>(type: "uuid", nullable: false),
                    Weekday = table.Column<int>(type: "integer", nullable: false),
                    From = table.Column<TimeOnly>(type: "time without time zone", nullable: true),
                    To = table.Column<TimeOnly>(type: "time without time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_UsualDays", x => new { x.PlayerId, x.Weekday });
                    table.CheckConstraint("CK_UsualDays_Window", "(\"From\" IS NULL AND \"To\" IS NULL) OR (\"From\" IS NOT NULL AND \"To\" IS NOT NULL AND \"From\" < \"To\")");
                    table.ForeignKey(
                        name: "FK_UsualDays_Players_PlayerId",
                        column: x => x.PlayerId,
                        principalTable: "Players",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.AddCheckConstraint(
                name: "CK_AvailableDays_NotFree",
                table: "AvailableDays",
                sql: "NOT \"NotFree\" OR \"From\" IS NULL");
        }
    }
}
