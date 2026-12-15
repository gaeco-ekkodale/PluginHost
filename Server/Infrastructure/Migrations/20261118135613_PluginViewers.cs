using System;
using System.Collections.Generic;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Gaeco.PluginHost.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class PluginViewers : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AlterColumn<string>(
                name: "Route",
                table: "Plugins",
                type: "text",
                nullable: true,
                oldClrType: typeof(string),
                oldType: "text");

            migrationBuilder.AlterColumn<Guid>(
                name: "GroupId",
                table: "Plugins",
                type: "uuid",
                nullable: true,
                oldClrType: typeof(Guid),
                oldType: "uuid");

            migrationBuilder.AddColumn<string>(
                name: "Kind",
                table: "Plugins",
                type: "character varying(20)",
                maxLength: 20,
                nullable: false,
                defaultValue: "App");

            migrationBuilder.AddColumn<List<string>>(
                name: "ViewerClassifications",
                table: "Plugins",
                type: "text[]",
                nullable: false,
                defaultValueSql: "'{}'");

            migrationBuilder.AddColumn<List<string>>(
                name: "ViewerFormats",
                table: "Plugins",
                type: "text[]",
                nullable: false,
                defaultValueSql: "'{}'");

            migrationBuilder.AddColumn<string>(
                name: "ViewerIndicator",
                table: "Plugins",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "ViewerKeepMounted",
                table: "Plugins",
                type: "boolean",
                nullable: false,
                defaultValue: false);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "Kind",
                table: "Plugins");

            migrationBuilder.DropColumn(
                name: "ViewerClassifications",
                table: "Plugins");

            migrationBuilder.DropColumn(
                name: "ViewerFormats",
                table: "Plugins");

            migrationBuilder.DropColumn(
                name: "ViewerIndicator",
                table: "Plugins");

            migrationBuilder.DropColumn(
                name: "ViewerKeepMounted",
                table: "Plugins");

            migrationBuilder.AlterColumn<string>(
                name: "Route",
                table: "Plugins",
                type: "text",
                nullable: false,
                defaultValue: "",
                oldClrType: typeof(string),
                oldType: "text",
                oldNullable: true);

            migrationBuilder.AlterColumn<Guid>(
                name: "GroupId",
                table: "Plugins",
                type: "uuid",
                nullable: false,
                defaultValue: new Guid("00000000-0000-0000-0000-000000000000"),
                oldClrType: typeof(Guid),
                oldType: "uuid",
                oldNullable: true);
        }
    }
}
