using System.Collections.Generic;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SocialTennis.Api.Migrations
{
    /// <inheritdoc />
    public partial class SocialCourtNames : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<List<string>>(
                name: "CourtNames",
                table: "SocialSessions",
                type: "text[]",
                nullable: true);

            // The Socials there are have no names for their courts yet (#120): a NOT NULL column needs a value for them.
            migrationBuilder.AddColumn<List<string>>(
                name: "CourtNames",
                table: "Socials",
                type: "text[]",
                nullable: false,
                defaultValueSql: "'{}'");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "CourtNames",
                table: "SocialSessions");

            migrationBuilder.DropColumn(
                name: "CourtNames",
                table: "Socials");
        }
    }
}
