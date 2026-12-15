using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Gaeco.PluginHost.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AppClientNames : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // The next snapshot reports the observations again, per client.
            migrationBuilder.Sql("DELETE FROM \"AppObservations\";");

            migrationBuilder.RenameColumn(
                name: "Clients",
                table: "AppObservations",
                newName: "Client");

            migrationBuilder.RenameColumn(
                name: "PackageId",
                table: "AppObservations",
                newName: "ClientId");

            migrationBuilder.CreateTable(
                name: "AppClientOwners",
                columns: table => new
                {
                    ClientId = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    PackageId = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AppClientOwners", x => x.ClientId);
                });

            migrationBuilder.CreateIndex(
                name: "IX_AppClientOwners_PackageId",
                table: "AppClientOwners",
                column: "PackageId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "AppClientOwners");

            migrationBuilder.RenameColumn(
                name: "Client",
                table: "AppObservations",
                newName: "Clients");

            migrationBuilder.RenameColumn(
                name: "ClientId",
                table: "AppObservations",
                newName: "PackageId");
        }
    }
}
