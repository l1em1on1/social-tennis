using System;
using System.Collections.Generic;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SocialTennis.Api.Migrations
{
    /// <inheritdoc />
    public partial class WeeksPlayedWithout : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // The courts a week was played without that have opened since (#352 review), in place of rewriting its
            // picks. Nothing to carry over: ClubCourts, just before, left every week with no courts.
            migrationBuilder.AddColumn<List<Guid>>(
                name: "PlayedWithout",
                table: "SocialSessions",
                type: "uuid[]",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "PlayedWithout",
                table: "SocialSessions");
        }
    }
}
