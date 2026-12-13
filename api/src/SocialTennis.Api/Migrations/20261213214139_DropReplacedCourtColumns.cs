﻿using System;
using System.Collections.Generic;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SocialTennis.Api.Migrations
{
    /// <summary>
    /// Drops the two columns court closures replaced (ADR-0045), a release after <c>CourtClosures</c> stopped reading
    /// them: the revision before no longer serves on this schema (docs/architecture.md, "Release flow"). Neither is in
    /// the model, so the snapshot doesn't change.
    /// </summary>
    public partial class DropReplacedCourtColumns : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "PlayedWithout",
                table: "SocialSessions");

            migrationBuilder.DropColumn(
                name: "DisabledAt",
                table: "Courts");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // Back as InitialCreate made them, empty: CourtClosures' own Down fills DisabledAt from the closures.
            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "DisabledAt",
                table: "Courts",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<List<Guid>>(
                name: "PlayedWithout",
                table: "SocialSessions",
                type: "uuid[]",
                nullable: true);
        }
    }
}
