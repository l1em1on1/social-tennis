using System;
using System.Collections.Generic;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SocialTennis.Api.Migrations
{
    /// <inheritdoc />
    public partial class CourtClosures : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "CourtClosures",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    CourtId = table.Column<Guid>(type: "uuid", nullable: false),
                    FirstDay = table.Column<DateOnly>(type: "date", nullable: false),
                    LastDay = table.Column<DateOnly>(type: "date", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CourtClosures", x => x.Id);
                    table.CheckConstraint("CK_CourtClosures_Days", "\"LastDay\" IS NULL OR \"LastDay\" >= \"FirstDay\"");
                    table.ForeignKey(
                        name: "FK_CourtClosures_Courts_CourtId",
                        column: x => x.CourtId,
                        principalTable: "Courts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_CourtClosures_CourtId",
                table: "CourtClosures",
                column: "CourtId");

            // A court disabled now is closed from the day it was disabled, where its Club is, until further notice
            // (ADR-0045).
            migrationBuilder.Sql(
                """
                INSERT INTO "CourtClosures" ("Id", "CourtId", "FirstDay", "LastDay")
                SELECT gen_random_uuid(), court."Id", (court."DisabledAt" AT TIME ZONE club."TimeZone")::date, NULL
                FROM "Courts" court
                JOIN "Clubs" club ON club."Id" = court."ClubId"
                WHERE court."DisabledAt" IS NOT NULL;
                """);

            // Courts."DisabledAt" and SocialSessions."PlayedWithout" stay, unmapped, for one release: the revision before
            // this one reads them while it still serves on this schema (docs/architecture.md, "Release flow"). Both are
            // nullable, so nothing that writes these tables now needs them. DropReplacedCourtColumns drops them (ADR-0045).
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // A court closed until further notice is disabled again, from the start of its first day where its Club is,
            // and no other: one whose closure was removed since is open again.
            migrationBuilder.Sql(
                """
                UPDATE "Courts" court
                SET "DisabledAt" = (
                    SELECT min(closure."FirstDay")::timestamp AT TIME ZONE club."TimeZone"
                    FROM "CourtClosures" closure
                    WHERE closure."CourtId" = court."Id" AND closure."LastDay" IS NULL)
                FROM "Clubs" club
                WHERE club."Id" = court."ClubId";
                """);

            migrationBuilder.DropTable(
                name: "CourtClosures");
        }
    }
}
