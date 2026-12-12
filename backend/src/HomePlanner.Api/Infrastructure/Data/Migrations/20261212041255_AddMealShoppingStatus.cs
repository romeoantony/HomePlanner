using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace HomePlanner.Api.Infrastructure.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddMealShoppingStatus : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "LastSentToShoppingAtUtc",
                table: "MealPlans",
                type: "TEXT",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "LastSentToShoppingAtUtc",
                table: "MealPlans");
        }
    }
}
