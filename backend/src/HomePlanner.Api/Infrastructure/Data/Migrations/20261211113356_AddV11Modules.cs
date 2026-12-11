using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace HomePlanner.Api.Infrastructure.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddV11Modules : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "BillReminders",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "TEXT", nullable: false),
                    Title = table.Column<string>(type: "TEXT", maxLength: 120, nullable: false),
                    VendorOrNotes = table.Column<string>(type: "TEXT", maxLength: 500, nullable: true),
                    Amount = table.Column<decimal>(type: "TEXT", precision: 18, scale: 2, nullable: true),
                    CurrencySymbol = table.Column<string>(type: "TEXT", maxLength: 8, nullable: false),
                    Frequency = table.Column<int>(type: "INTEGER", nullable: false),
                    Interval = table.Column<int>(type: "INTEGER", nullable: false),
                    NextDueDate = table.Column<DateOnly>(type: "TEXT", nullable: false),
                    AutoPay = table.Column<bool>(type: "INTEGER", nullable: false),
                    IsArchived = table.Column<bool>(type: "INTEGER", nullable: false),
                    AssignedMemberId = table.Column<Guid>(type: "TEXT", nullable: true),
                    CreatedAtUtc = table.Column<string>(type: "TEXT", nullable: false),
                    UpdatedAtUtc = table.Column<string>(type: "TEXT", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_BillReminders", x => x.Id);
                    table.ForeignKey(
                        name: "FK_BillReminders_Members_AssignedMemberId",
                        column: x => x.AssignedMemberId,
                        principalTable: "Members",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                });

            migrationBuilder.CreateTable(
                name: "HomeNotes",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "TEXT", nullable: false),
                    Title = table.Column<string>(type: "TEXT", maxLength: 120, nullable: false),
                    Content = table.Column<string>(type: "TEXT", maxLength: 4000, nullable: false),
                    BookmarkUrl = table.Column<string>(type: "TEXT", maxLength: 500, nullable: true),
                    Tag = table.Column<string>(type: "TEXT", maxLength: 40, nullable: true),
                    IsPinned = table.Column<bool>(type: "INTEGER", nullable: false),
                    UpdatedByMemberId = table.Column<Guid>(type: "TEXT", nullable: true),
                    CreatedAtUtc = table.Column<string>(type: "TEXT", nullable: false),
                    UpdatedAtUtc = table.Column<string>(type: "TEXT", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_HomeNotes", x => x.Id);
                    table.ForeignKey(
                        name: "FK_HomeNotes_Members_UpdatedByMemberId",
                        column: x => x.UpdatedByMemberId,
                        principalTable: "Members",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                });

            migrationBuilder.CreateTable(
                name: "ShoppingItems",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "TEXT", nullable: false),
                    Name = table.Column<string>(type: "TEXT", maxLength: 120, nullable: false),
                    Quantity = table.Column<string>(type: "TEXT", maxLength: 40, nullable: true),
                    AisleOrCategory = table.Column<string>(type: "TEXT", maxLength: 40, nullable: false),
                    IsChecked = table.Column<bool>(type: "INTEGER", nullable: false),
                    AddedByMemberId = table.Column<Guid>(type: "TEXT", nullable: true),
                    CheckedAtUtc = table.Column<string>(type: "TEXT", nullable: true),
                    CreatedAtUtc = table.Column<string>(type: "TEXT", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ShoppingItems", x => x.Id);
                    table.ForeignKey(
                        name: "FK_ShoppingItems_Members_AddedByMemberId",
                        column: x => x.AddedByMemberId,
                        principalTable: "Members",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                });

            migrationBuilder.CreateTable(
                name: "BillPayments",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "TEXT", nullable: false),
                    BillReminderId = table.Column<Guid>(type: "TEXT", nullable: false),
                    PaidByMemberId = table.Column<Guid>(type: "TEXT", nullable: true),
                    PaidAmount = table.Column<decimal>(type: "TEXT", precision: 18, scale: 2, nullable: true),
                    DueDateForCycle = table.Column<DateOnly>(type: "TEXT", nullable: false),
                    PaidDate = table.Column<DateOnly>(type: "TEXT", nullable: false),
                    PaidAtUtc = table.Column<string>(type: "TEXT", nullable: false),
                    Notes = table.Column<string>(type: "TEXT", maxLength: 300, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_BillPayments", x => x.Id);
                    table.ForeignKey(
                        name: "FK_BillPayments_BillReminders_BillReminderId",
                        column: x => x.BillReminderId,
                        principalTable: "BillReminders",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_BillPayments_Members_PaidByMemberId",
                        column: x => x.PaidByMemberId,
                        principalTable: "Members",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                });

            migrationBuilder.CreateIndex(
                name: "IX_BillPayments_BillReminderId_PaidAtUtc",
                table: "BillPayments",
                columns: new[] { "BillReminderId", "PaidAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_BillPayments_PaidByMemberId",
                table: "BillPayments",
                column: "PaidByMemberId");

            migrationBuilder.CreateIndex(
                name: "IX_BillReminders_AssignedMemberId",
                table: "BillReminders",
                column: "AssignedMemberId");

            migrationBuilder.CreateIndex(
                name: "IX_BillReminders_IsArchived_NextDueDate",
                table: "BillReminders",
                columns: new[] { "IsArchived", "NextDueDate" });

            migrationBuilder.CreateIndex(
                name: "IX_HomeNotes_IsPinned_UpdatedAtUtc",
                table: "HomeNotes",
                columns: new[] { "IsPinned", "UpdatedAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_HomeNotes_UpdatedByMemberId",
                table: "HomeNotes",
                column: "UpdatedByMemberId");

            migrationBuilder.CreateIndex(
                name: "IX_ShoppingItems_AddedByMemberId",
                table: "ShoppingItems",
                column: "AddedByMemberId");

            migrationBuilder.CreateIndex(
                name: "IX_ShoppingItems_IsChecked_AisleOrCategory",
                table: "ShoppingItems",
                columns: new[] { "IsChecked", "AisleOrCategory" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "BillPayments");

            migrationBuilder.DropTable(
                name: "HomeNotes");

            migrationBuilder.DropTable(
                name: "ShoppingItems");

            migrationBuilder.DropTable(
                name: "BillReminders");
        }
    }
}
