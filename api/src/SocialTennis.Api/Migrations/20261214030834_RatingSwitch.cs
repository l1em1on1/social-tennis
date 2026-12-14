using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SocialTennis.Api.Migrations
{
    /// <summary>
    /// A Club's switch to the Rating worked out from results (ADR-0044), off for every Club, and a guest's Level on a
    /// week, which its draw reads while the switch is on. A Player's reply has no Level of its own.
    /// </summary>
    public partial class RatingSwitch : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_SocialReplies_Guest",
                table: "SocialReplies");

            migrationBuilder.AddColumn<int>(
                name: "GuestLevel",
                table: "SocialReplies",
                type: "integer",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "UsesWorkedOutRating",
                table: "Clubs",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddCheckConstraint(
                name: "CK_SocialReplies_Guest",
                table: "SocialReplies",
                sql: "(\"PlayerId\" IS NULL) = (\"GuestRating\" IS NOT NULL) AND (\"PlayerId\" IS NOT NULL OR \"Answer\" = 1) AND (\"PlayerId\" IS NULL OR (\"GuestName\" IS NULL AND \"GuestLevel\" IS NULL))");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_SocialReplies_Guest",
                table: "SocialReplies");

            migrationBuilder.DropColumn(
                name: "GuestLevel",
                table: "SocialReplies");

            migrationBuilder.DropColumn(
                name: "UsesWorkedOutRating",
                table: "Clubs");

            migrationBuilder.AddCheckConstraint(
                name: "CK_SocialReplies_Guest",
                table: "SocialReplies",
                sql: "(\"PlayerId\" IS NULL) = (\"GuestRating\" IS NOT NULL) AND (\"PlayerId\" IS NOT NULL OR \"Answer\" = 1) AND (\"PlayerId\" IS NULL OR \"GuestName\" IS NULL)");
        }
    }
}
