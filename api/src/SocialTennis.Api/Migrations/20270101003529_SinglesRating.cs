using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SocialTennis.Api.Migrations
{
    /// <inheritdoc />
    public partial class SinglesRating : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateOnly>(
                name: "SinglesLastRatedOn",
                table: "ClubMemberships",
                type: "date",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "SinglesRating",
                table: "ClubMemberships",
                type: "integer",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "SinglesResults",
                table: "ClubMemberships",
                type: "integer",
                nullable: true);

            // Until the next calculation, a singles League goes by the Rating it went by before.
            migrationBuilder.Sql("""UPDATE "ClubMemberships" SET "SinglesRating" = "WorkedOutRating";""");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "SinglesLastRatedOn",
                table: "ClubMemberships");

            migrationBuilder.DropColumn(
                name: "SinglesRating",
                table: "ClubMemberships");

            migrationBuilder.DropColumn(
                name: "SinglesResults",
                table: "ClubMemberships");
        }
    }
}
