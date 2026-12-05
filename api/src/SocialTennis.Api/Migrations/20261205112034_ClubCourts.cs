using System;
using System.Collections.Generic;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SocialTennis.Api.Migrations
{
    /// <inheritdoc />
    public partial class ClubCourts : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // A Social's courts are picked from its Club's (#352), in place of a number of courts and #344's names for
            // them. Nothing is carried over: there were no Socials to carry (the owner, 2026-12-04).
            migrationBuilder.DropColumn(
                name: "CourtNames",
                table: "SocialSessions");

            migrationBuilder.DropColumn(
                name: "Courts",
                table: "SocialSessions");

            migrationBuilder.DropColumn(
                name: "CourtNames",
                table: "Socials");

            migrationBuilder.DropColumn(
                name: "Courts",
                table: "Socials");

            migrationBuilder.AddColumn<List<Guid>>(
                name: "CourtIds",
                table: "SocialSessions",
                type: "uuid[]",
                nullable: true);

            // A NOT NULL column needs a value for any Social there is: none picked, so its weeks have no courts.
            migrationBuilder.AddColumn<List<Guid>>(
                name: "CourtIds",
                table: "Socials",
                type: "uuid[]",
                nullable: false,
                defaultValueSql: "'{}'");

            migrationBuilder.CreateTable(
                name: "Courts",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    ClubId = table.Column<Guid>(type: "uuid", nullable: false),
                    Number = table.Column<int>(type: "integer", nullable: false),
                    Surface = table.Column<int>(type: "integer", nullable: false),
                    Lights = table.Column<bool>(type: "boolean", nullable: false),
                    DisabledAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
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

            migrationBuilder.CreateIndex(
                name: "IX_Courts_ClubId_Number",
                table: "Courts",
                columns: new[] { "ClubId", "Number" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "Courts");

            migrationBuilder.DropColumn(
                name: "CourtIds",
                table: "SocialSessions");

            migrationBuilder.DropColumn(
                name: "CourtIds",
                table: "Socials");

            migrationBuilder.AddColumn<List<string>>(
                name: "CourtNames",
                table: "SocialSessions",
                type: "text[]",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "Courts",
                table: "SocialSessions",
                type: "integer",
                nullable: true);

            migrationBuilder.AddColumn<List<string>>(
                name: "CourtNames",
                table: "Socials",
                type: "text[]",
                nullable: false,
                defaultValueSql: "'{}'");

            migrationBuilder.AddColumn<int>(
                name: "Courts",
                table: "Socials",
                type: "integer",
                nullable: false,
                defaultValue: 0);
        }
    }
}
