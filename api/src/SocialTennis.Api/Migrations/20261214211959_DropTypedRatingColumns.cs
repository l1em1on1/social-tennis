using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SocialTennis.Api.Migrations
{
    /// <summary>
    /// Drops the typed Rating's three columns (ADR-0044), a release after the revisions that stopped reading them:
    /// <c>Players."Rating"</c> after <c>RatingPerClub</c>, and <c>ClubMemberships."Rating"</c> and
    /// <c>SocialReplies."GuestRating"</c> after <c>RatingSwitch</c>. The revision before no longer serves on this schema
    /// (docs/architecture.md, "Release flow"). None is in the model; the guest check, which is, no longer names a guest's
    /// Rating.
    /// </summary>
    /// <remarks>
    /// Regenerated, keep this <see cref="Up"/> and <see cref="Down"/>: the scaffold only rewrites the guest check, since
    /// none of the columns is in the model.
    /// </remarks>
    public partial class DropTypedRatingColumns : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_SocialReplies_Guest",
                table: "SocialReplies");

            migrationBuilder.DropColumn(
                name: "Rating",
                table: "Players");

            migrationBuilder.DropColumn(
                name: "Rating",
                table: "ClubMemberships");

            migrationBuilder.DropColumn(
                name: "GuestRating",
                table: "SocialReplies");

            migrationBuilder.AddCheckConstraint(
                name: "CK_SocialReplies_Guest",
                table: "SocialReplies",
                sql: "(\"PlayerId\" IS NOT NULL OR \"Answer\" = 1) AND (\"PlayerId\" IS NULL OR (\"GuestName\" IS NULL AND \"GuestLevel\" IS NULL))");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_SocialReplies_Guest",
                table: "SocialReplies");

            // Back as InitialCreate and RatingPerClub made them, each at its default: the numbers they held are gone.
            // Players."Rating" isn't filled from the first membership, as RatingPerClub's Down fills it: every
            // membership's is back at 1 too. A guest's comes back empty, which RatingSwitch's check allows.
            migrationBuilder.AddColumn<int>(
                name: "Rating",
                table: "Players",
                type: "integer",
                nullable: false,
                defaultValue: 1);

            migrationBuilder.AddColumn<int>(
                name: "Rating",
                table: "ClubMemberships",
                type: "integer",
                nullable: false,
                defaultValue: 1);

            migrationBuilder.AddColumn<int>(
                name: "GuestRating",
                table: "SocialReplies",
                type: "integer",
                nullable: true);

            migrationBuilder.AddCheckConstraint(
                name: "CK_SocialReplies_Guest",
                table: "SocialReplies",
                sql: "(\"PlayerId\" IS NOT NULL OR \"Answer\" = 1) AND (\"PlayerId\" IS NULL OR (\"GuestName\" IS NULL AND \"GuestRating\" IS NULL AND \"GuestLevel\" IS NULL))");
        }
    }
}
