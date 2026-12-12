using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using HomePlanner.Api.Contracts;
using HomePlanner.Api.Domain;

namespace HomePlanner.Api.Tests;

public sealed class V12FeaturesTests
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter() }
    };

    [Fact]
    public async Task SubtasksMealsInventoryPushAndBackupRestore_WorkEndToEnd()
    {
        using var factory = new TestAppFactory();
        using var client = factory.CreateClient();

        var today = new DateOnly(2026, 12, 11);

        // 1. Subtasks on recurring routine + inline toggle + reset on completion
        var createTaskRes = await client.PostAsJsonAsync("/api/tasks", new UpsertTaskRequest(
            "Clean Kitchen",
            null,
            today,
            null,
            TimeOfDaySlot.Evening,
            TaskPriority.Medium,
            RecurrenceMode.FixedSchedule,
            RecurrenceFrequency.Daily,
            1,
            null,
            null,
            null,
            null,
            [
                new UpsertSubtaskRequest(null, "Load dishwasher", false),
                new UpsertSubtaskRequest(null, "Wipe counters", false)
            ]));
        createTaskRes.EnsureSuccessStatusCode();
        var task = await createTaskRes.Content.ReadFromJsonAsync<TaskDto>(JsonOptions);
        Assert.NotNull(task);
        Assert.Equal(2, task.Subtasks!.Count);

        var toggleSub = await client.PostAsync($"/api/tasks/{task.Id}/subtasks/{task.Subtasks[0].Id}/toggle", null);
        toggleSub.EnsureSuccessStatusCode();
        var afterToggle = await toggleSub.Content.ReadFromJsonAsync<TaskDto>(JsonOptions);
        Assert.True(afterToggle!.Subtasks![0].IsDone);

        var completeTask = await client.PostAsJsonAsync(
            $"/api/tasks/{task.Id}/complete",
            new CompleteTaskRequest(null, today, null));
        completeTask.EnsureSuccessStatusCode();
        var completed = await completeTask.Content.ReadFromJsonAsync<TaskActionResultDto>(JsonOptions);
        Assert.All(completed!.Task.Subtasks!, s => Assert.False(s.IsDone));

        // 2. Weekly Meal Planner + Send ingredients to Shopping List
        var mealRes = await client.PutAsJsonAsync("/api/meals", new UpsertMealPlanRequest(
            today,
            MealSlot.Dinner,
            "Pasta Marinara",
            "Quick weeknight dinner",
            [
                new MealIngredientDto("Spaghetti", "1 box", "Pantry"),
                new MealIngredientDto("Marinara Sauce", "1 jar", "Pantry")
            ],
            null));
        mealRes.EnsureSuccessStatusCode();
        var meal = await mealRes.Content.ReadFromJsonAsync<MealPlanEntryDto>(JsonOptions);
        Assert.NotNull(meal);
        Assert.Equal(2, meal.Ingredients.Count);

        var pushToShop = await client.PostAsync($"/api/meals/{meal.Id}/send-to-shopping", null);
        pushToShop.EnsureSuccessStatusCode();
        var shopResult = await pushToShop.Content.ReadFromJsonAsync<SendToShoppingResultDto>(JsonOptions);
        Assert.NotNull(shopResult);
        Assert.Equal(2, shopResult.AddedCount);
        Assert.Equal(0, shopResult.UpdatedCount);
        Assert.Equal(2, shopResult.TotalUncheckedShoppingCount);

        // Sending another meal with overlapping ingredient merges quantities instead of duplicating
        var meal2Res = await client.PutAsJsonAsync("/api/meals", new UpsertMealPlanRequest(
            today.AddDays(1),
            MealSlot.Lunch,
            "Quick Spaghetti",
            null,
            [new MealIngredientDto("spaghetti", "2 box", "Pantry")],
            null));
        meal2Res.EnsureSuccessStatusCode();
        var meal2 = await meal2Res.Content.ReadFromJsonAsync<MealPlanEntryDto>(JsonOptions);

        var sendWeekRes = await client.PostAsync($"/api/meals/send-week-to-shopping?start={today:yyyy-MM-dd}&days=7", null);
        sendWeekRes.EnsureSuccessStatusCode();
        var weekResult = await sendWeekRes.Content.ReadFromJsonAsync<SendToShoppingResultDto>(JsonOptions);
        Assert.Equal(0, weekResult!.AddedCount);
        Assert.Equal(1, weekResult.UpdatedCount);
        Assert.Equal(2, weekResult.TotalUncheckedShoppingCount);

        var shopList = await client.GetFromJsonAsync<List<ShoppingItemDto>>("/api/shopping", JsonOptions);
        Assert.Equal(2, shopList!.Count);
        Assert.Equal("3 box", shopList.Single(s => s.Name.Equals("Spaghetti", StringComparison.OrdinalIgnoreCase)).Quantity);

        // 3. Home Inventory + Create Maintenance Task
        var invRes = await client.PostAsJsonAsync("/api/inventory", new UpsertInventoryItemRequest(
            "Furnace HVAC",
            "Basement",
            "Trane XR95",
            "SN-998877",
            new DateOnly(2024, 5, 1),
            new DateOnly(2029, 5, 1),
            today.AddDays(7),
            3,
            "16x25x1 MERV 11 filter"));
        invRes.EnsureSuccessStatusCode();
        var inv = await invRes.Content.ReadFromJsonAsync<InventoryItemDto>(JsonOptions);
        Assert.NotNull(inv);

        var maintTaskRes = await client.PostAsync($"/api/inventory/{inv.Id}/create-task", null);
        maintTaskRes.EnsureSuccessStatusCode();
        var maintTask = await maintTaskRes.Content.ReadFromJsonAsync<TaskDto>(JsonOptions);
        Assert.Equal("Service Furnace HVAC", maintTask!.Title);
        Assert.Equal(RecurrenceMode.AfterCompletion, maintTask.RecurrenceMode);

        // 4. Push status & subscription
        var pushStatus = await client.GetFromJsonAsync<PushStatusDto>("/api/push/status", JsonOptions);
        Assert.NotNull(pushStatus);
        Assert.False(string.IsNullOrWhiteSpace(pushStatus.PublicKey));

        var subRes = await client.PostAsJsonAsync("/api/push/subscribe", new PushSubscribeRequest(
            "https://push.example.local/sub/1", "p256dh-key", "auth-key", null));
        Assert.Equal(HttpStatusCode.NoContent, subRes.StatusCode);

        var updatedPushStatus = await client.GetFromJsonAsync<PushStatusDto>("/api/push/status", JsonOptions);
        Assert.Equal(1, updatedPushStatus!.SubscriptionCount);

        // 5. System LAN info
        var lanInfo = await client.GetFromJsonAsync<LanInfoDto>("/api/system/lan-info", JsonOptions);
        Assert.NotNull(lanInfo);
        Assert.False(string.IsNullOrWhiteSpace(lanInfo.RecommendedUrl));

        // 6. Backup Export -> Delete -> Backup Import roundtrip
        var exportRes = await client.GetAsync("/api/backup/export");
        exportRes.EnsureSuccessStatusCode();
        var snapshot = await exportRes.Content.ReadFromJsonAsync<HouseholdBackupDto>(JsonOptions);
        Assert.NotNull(snapshot);
        Assert.Equal(2, snapshot.Meals!.Count);
        Assert.Single(snapshot.InventoryItems!);

        await client.DeleteAsync($"/api/inventory/{inv.Id}");
        await client.DeleteAsync($"/api/meals/{meal.Id}");
        await client.DeleteAsync($"/api/meals/{meal2.Id}");

        var importRes = await client.PostAsJsonAsync("/api/backup/import", snapshot, JsonOptions);
        importRes.EnsureSuccessStatusCode();
        var importSummary = await importRes.Content.ReadFromJsonAsync<BackupImportResultDto>(JsonOptions);
        Assert.Equal(2, importSummary!.MealsCount);
        Assert.Equal(1, importSummary.InventoryCount);

        var restoredInv = await client.GetFromJsonAsync<List<InventoryItemDto>>("/api/inventory", JsonOptions);
        Assert.Single(restoredInv!);
    }
}
