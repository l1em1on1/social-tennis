using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SocialTennis.Api.Migrations
{
    /// <inheritdoc />
    public partial class ClubRatingHistory : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateOnly>(
                name: "LastRatedOn",
                table: "ClubMemberships",
                type: "date",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "RatingResults",
                table: "ClubMemberships",
                type: "integer",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "LastRatedOn",
                table: "ClubMemberships");

            migrationBuilder.DropColumn(
                name: "RatingResults",
                table: "ClubMemberships");
        }
    }
}
