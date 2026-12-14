using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SocialTennis.Api.Migrations
{
    /// <summary>
    /// A Club's switch to the Rating worked out from results (ADR-0044), off for every Club, and a guest's Level on a
    /// week, which the draw counts them at. The Rating its managers typed, a member's and a guest's, is no longer read.
    /// </summary>
    /// <remarks>
    /// <list type="bullet">
    /// <item>
    /// <c>ClubMemberships."Rating"</c> and <c>SocialReplies."GuestRating"</c> stay, unmapped, for one release: the
    /// revision before reads and writes them while it still serves on this schema (docs/architecture.md, "Release
    /// flow"). The scaffold drops the first and renames the second to <c>"GuestLevel"</c>, which would turn every
    /// guest's Rating into a Level: both were taken out by hand. DropTypedRatingColumns drops them, a release later.
    /// </item>
    /// <item>
    /// The guest check no longer needs a guest's Rating, which this revision leaves null, and still lets the revision
    /// before give one. A membership this revision inserts takes <c>"Rating"</c>'s default of 1.
    /// </item>
    /// </list>
    /// Regenerated, keep this <see cref="Up"/> and <see cref="Down"/>.
    /// </remarks>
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
                sql: "(\"PlayerId\" IS NOT NULL OR \"Answer\" = 1) AND (\"PlayerId\" IS NULL OR (\"GuestName\" IS NULL AND \"GuestRating\" IS NULL AND \"GuestLevel\" IS NULL))");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_SocialReplies_Guest",
                table: "SocialReplies");

            // The old check needs a guest's Rating: 1 for one added without, as the revision before gives them.
            migrationBuilder.Sql("""
                UPDATE "SocialReplies" SET "GuestRating" = 1 WHERE "PlayerId" IS NULL AND "GuestRating" IS NULL;
                """);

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
