using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Gaeco.PluginHost.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AppRegistrations : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "AppDeployments",
                columns: table => new
                {
                    OperationId = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    PackageId = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    Stack = table.Column<string>(type: "text", nullable: false),
                    Clients = table.Column<string>(type: "jsonb", nullable: false),
                    Added = table.Column<string>(type: "jsonb", nullable: false),
                    State = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    UpdatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AppDeployments", x => x.OperationId);
                });

            migrationBuilder.CreateTable(
                name: "AppRegistrations",
                columns: table => new
                {
                    PackageId = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    Stack = table.Column<string>(type: "text", nullable: false),
                    Clients = table.Column<string>(type: "jsonb", nullable: false),
                    Uninstalled = table.Column<bool>(type: "boolean", nullable: false),
                    UpdatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AppRegistrations", x => x.PackageId);
                });

            migrationBuilder.CreateIndex(
                name: "IX_AppDeployments_State",
                table: "AppDeployments",
                column: "State");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "AppDeployments");

            migrationBuilder.DropTable(
                name: "AppRegistrations");
        }
    }
}
