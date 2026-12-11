using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using HomePlanner.Api.Contracts;
using HomePlanner.Api.Domain;

namespace HomePlanner.Api.Tests;

public sealed class V11ModulesTests
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter() }
    };

    [Fact]
    public async Task ShoppingNotesBillsAndBackupEndpoints_WorkEndToEnd()
    {
        using var factory = new TestAppFactory();
        using var client = factory.CreateClient();

        // Create and edit a member + archive/restore flow
        var memberRes = await client.PostAsJsonAsync("/api/members", new UpsertMemberRequest(
            "Alex", "#2563EB", "🧑", null, null));
        memberRes.EnsureSuccessStatusCode();
        var member = await memberRes.Content.ReadFromJsonAsync<MemberDto>(JsonOptions);
        Assert.NotNull(member);

        var editMemberRes = await client.PutAsJsonAsync($"/api/members/{member.Id}", new UpsertMemberRequest(
            "Alex Updated", "#0F766E", "🏠", null, true));
        editMemberRes.EnsureSuccessStatusCode();
        var archivedList = await client.GetFromJsonAsync<List<MemberDto>>("/api/members?includeArchived=true", JsonOptions);
        Assert.Contains(archivedList!, m => m.Id == member.Id && m.Name == "Alex Updated" && m.IsArchived);

        // Shopping list: create, toggle, clear checked
        var shopRes = await client.PostAsJsonAsync("/api/shopping", new UpsertShoppingItemRequest(
            "Whole Milk", "1 gal", "Dairy", member.Id));
        shopRes.EnsureSuccessStatusCode();
        var shopItem = await shopRes.Content.ReadFromJsonAsync<ShoppingItemDto>(JsonOptions);
        Assert.NotNull(shopItem);
        Assert.False(shopItem.IsChecked);

        var toggleRes = await client.PostAsync($"/api/shopping/{shopItem.Id}/toggle", null);
        toggleRes.EnsureSuccessStatusCode();
        var toggled = await toggleRes.Content.ReadFromJsonAsync<ShoppingItemDto>(JsonOptions);
        Assert.True(toggled!.IsChecked);

        var clearRes = await client.DeleteAsync("/api/shopping/checked");
        Assert.Equal(HttpStatusCode.NoContent, clearRes.StatusCode);

        var afterClear = await client.GetFromJsonAsync<List<ShoppingItemDto>>("/api/shopping", JsonOptions);
        Assert.Empty(afterClear!);

        // Notes: create valid note, reject javascript: URL
        var badNote = await client.PostAsJsonAsync("/api/notes", new UpsertHomeNoteRequest(
            "Bad", "Body", "javascript:alert(1)", "Info", false, member.Id));
        Assert.Equal(HttpStatusCode.BadRequest, badNote.StatusCode);

        var goodNote = await client.PostAsJsonAsync("/api/notes", new UpsertHomeNoteRequest(
            "Home Wi-Fi", "Network: Home5G", "https://router.local/", "Wi-Fi", true, member.Id));
        goodNote.EnsureSuccessStatusCode();
        var noteDto = await goodNote.Content.ReadFromJsonAsync<HomeNoteDto>(JsonOptions);
        Assert.True(noteDto!.IsPinned);

        // Bills: create monthly bill, pay -> advances NextDueDate, undo -> restores NextDueDate
        var dueDate = new DateOnly(2026, 12, 15);
        var billRes = await client.PostAsJsonAsync("/api/bills", new UpsertBillReminderRequest(
            "Internet", "Fiber ISP", 65.00m, "$", BillFrequency.Monthly, 1, dueDate, true, member.Id));
        billRes.EnsureSuccessStatusCode();
        var bill = await billRes.Content.ReadFromJsonAsync<BillReminderDto>(JsonOptions);
        Assert.NotNull(bill);

        var payRes = await client.PostAsJsonAsync($"/api/bills/{bill.Id}/pay", new PayBillRequest(
            member.Id, new DateOnly(2026, 12, 11), 65.00m, "Paid online"));
        payRes.EnsureSuccessStatusCode();
        var paid = await payRes.Content.ReadFromJsonAsync<PayBillResultDto>(JsonOptions);
        Assert.Equal(new DateOnly(2027, 1, 15), paid!.Bill.NextDueDate);

        var undoPay = await client.DeleteAsync($"/api/bills/payments/{paid.Payment.Id}");
        Assert.Equal(HttpStatusCode.NoContent, undoPay.StatusCode);

        var overview = await client.GetFromJsonAsync<BillsOverviewDto>("/api/bills", JsonOptions);
        Assert.Equal(dueDate, overview!.Bills.Single(b => b.Id == bill.Id).NextDueDate);

        // Backup: JSON export & SQLite snapshot
        var jsonBackupRes = await client.GetAsync("/api/backup/export");
        jsonBackupRes.EnsureSuccessStatusCode();
        var jsonBackup = await jsonBackupRes.Content.ReadFromJsonAsync<HouseholdBackupDto>(JsonOptions);
        Assert.NotNull(jsonBackup);
        Assert.Single(jsonBackup.Notes);
        Assert.Single(jsonBackup.Bills);

        var sqliteBackupRes = await client.GetAsync("/api/backup/sqlite");
        sqliteBackupRes.EnsureSuccessStatusCode();
        var dbBytes = await sqliteBackupRes.Content.ReadAsByteArrayAsync();
        Assert.True(dbBytes.Length > 1000);
        // SQLite header magic bytes: "SQLite format 3\0"
        Assert.Equal("SQLite format 3", System.Text.Encoding.ASCII.GetString(dbBytes, 0, 15));
    }
}
