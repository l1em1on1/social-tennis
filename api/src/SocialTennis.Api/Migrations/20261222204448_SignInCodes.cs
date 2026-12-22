using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SocialTennis.Api.Migrations
{
    /// <inheritdoc />
    public partial class SignInCodes : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "CodeHash",
                table: "MagicLinkTokens",
                type: "character varying(64)",
                maxLength: 64,
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "CodeTries",
                table: "MagicLinkTokens",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<string>(
                name: "RequestHash",
                table: "MagicLinkTokens",
                type: "character varying(64)",
                maxLength: 64,
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_MagicLinkTokens_RequestHash",
                table: "MagicLinkTokens",
                column: "RequestHash",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_MagicLinkTokens_RequestHash",
                table: "MagicLinkTokens");

            migrationBuilder.DropColumn(
                name: "CodeHash",
                table: "MagicLinkTokens");

            migrationBuilder.DropColumn(
                name: "CodeTries",
                table: "MagicLinkTokens");

            migrationBuilder.DropColumn(
                name: "RequestHash",
                table: "MagicLinkTokens");
        }
    }
}
