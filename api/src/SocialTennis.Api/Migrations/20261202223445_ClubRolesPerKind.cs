using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SocialTennis.Api.Migrations
{
    /// <summary>
    /// One role of each kind per Club and User (#15): a League manager can be a Social manager too. Up keeps every
    /// role held. Down drops the Social managers, a kind the code before knew nothing of, which leaves one role per
    /// Club and User again: a Club manager's covers the rest, so it is never held beside another.
    /// </summary>
    public partial class ClubRolesPerKind : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropPrimaryKey(
                name: "PK_ClubRoles",
                table: "ClubRoles");

            migrationBuilder.AddPrimaryKey(
                name: "PK_ClubRoles",
                table: "ClubRoles",
                columns: new[] { "ClubId", "UserId", "Kind" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // ClubRoleKind.SocialManager.
            migrationBuilder.Sql("""DELETE FROM "ClubRoles" WHERE "Kind" = 3;""");

            migrationBuilder.DropPrimaryKey(
                name: "PK_ClubRoles",
                table: "ClubRoles");

            migrationBuilder.AddPrimaryKey(
                name: "PK_ClubRoles",
                table: "ClubRoles",
                columns: new[] { "ClubId", "UserId" });
        }
    }
}
