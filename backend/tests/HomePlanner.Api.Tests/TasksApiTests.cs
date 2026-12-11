using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using HomePlanner.Api.Contracts;
using HomePlanner.Api.Domain;

namespace HomePlanner.Api.Tests;

public sealed class TasksApiTests
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter() }
    };

    [Fact]
    public async Task FullTaskLifecycle_TodayUpcomingAndUndoWork()
    {
        using var factory = new TestAppFactory();
        using var client = factory.CreateClient();

        // Create household member
        var memberRes = await client.PostAsJsonAsync("/api/members", new UpsertMemberRequest(
            "Romeo", "#2563EB", "🧑", null, null));
        memberRes.EnsureSuccessStatusCode();
        var member = await memberRes.Content.ReadFromJsonAsync<MemberDto>(JsonOptions);
        Assert.NotNull(member);

        // Categories should be seeded automatically
        var categories = await client.GetFromJsonAsync<List<CategoryDto>>("/api/categories", JsonOptions);
        Assert.NotNull(categories);
        Assert.NotEmpty(categories);

        var today = new DateOnly(2026, 12, 11);

        // Create one-off overdue task
        var overdueRes = await client.PostAsJsonAsync("/api/tasks", new UpsertTaskRequest(
            "Pay electric bill",
            "Check portal",
            today.AddDays(-1),
            null,
            TimeOfDaySlot.Morning,
            TaskPriority.High,
            RecurrenceMode.None,
            RecurrenceFrequency.Daily,
            1,
            null,
            null,
            member.Id,
            categories[0].Id));
        overdueRes.EnsureSuccessStatusCode();
        var overdueTask = await overdueRes.Content.ReadFromJsonAsync<TaskDto>(JsonOptions);
        Assert.NotNull(overdueTask);

        // Create daily routine due today
        var routineRes = await client.PostAsJsonAsync("/api/tasks", new UpsertTaskRequest(
            "Wipe kitchen counters",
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
            member.Id,
            categories[0].Id));
        routineRes.EnsureSuccessStatusCode();
        var routineTask = await routineRes.Content.ReadFromJsonAsync<TaskDto>(JsonOptions);
        Assert.NotNull(routineTask);

        // Verify /api/tasks/today
        var todayDto = await client.GetFromJsonAsync<TodayPlannerDto>(
            $"/api/tasks/today?today={today:yyyy-MM-dd}", JsonOptions);
        Assert.NotNull(todayDto);
        Assert.Single(todayDto.Overdue);
        Assert.Single(todayDto.TodayTasks);

        // Complete the routine -> advances DueDate to tomorrow and logs completion
        var completeRoutineRes = await client.PostAsJsonAsync(
            $"/api/tasks/{routineTask.Id}/complete",
            new CompleteTaskRequest(member.Id, today, null));
        completeRoutineRes.EnsureSuccessStatusCode();
        var completedRoutine = await completeRoutineRes.Content.ReadFromJsonAsync<TaskActionResultDto>(JsonOptions);
        Assert.NotNull(completedRoutine);
        Assert.False(completedRoutine.Task.IsCompleted);
        Assert.Equal(today.AddDays(1), completedRoutine.Task.DueDate);
        Assert.NotNull(completedRoutine.CompletionId);

        // Verify Upcoming 7 days includes the daily routine
        var upcoming = await client.GetFromJsonAsync<List<UpcomingDayDto>>(
            $"/api/tasks/upcoming?today={today:yyyy-MM-dd}&days=7", JsonOptions);
        Assert.NotNull(upcoming);
        Assert.Equal(7, upcoming.Count);
        Assert.All(upcoming, day => Assert.Contains(day.Items, i => i.Task.Id == routineTask.Id));

        // Undo completion from history -> restores DueDate back to today
        var undoRes = await client.DeleteAsync($"/api/history/{completedRoutine.CompletionId}");
        Assert.Equal(HttpStatusCode.NoContent, undoRes.StatusCode);

        var todayAfterUndo = await client.GetFromJsonAsync<TodayPlannerDto>(
            $"/api/tasks/today?today={today:yyyy-MM-dd}", JsonOptions);
        Assert.NotNull(todayAfterUndo);
        Assert.Contains(todayAfterUndo.TodayTasks, t => t.Id == routineTask.Id);

        // Complete one-off task, then verify duplicate completion returns Conflict
        var completeOneOff = await client.PostAsJsonAsync(
            $"/api/tasks/{overdueTask.Id}/complete",
            new CompleteTaskRequest(member.Id, today, null));
        completeOneOff.EnsureSuccessStatusCode();

        var duplicateComplete = await client.PostAsJsonAsync(
            $"/api/tasks/{overdueTask.Id}/complete",
            new CompleteTaskRequest(member.Id, today, null));
        Assert.Equal(HttpStatusCode.Conflict, duplicateComplete.StatusCode);

        var convertRes = await client.PutAsJsonAsync($"/api/tasks/{overdueTask.Id}", new UpsertTaskRequest(
            overdueTask.Title,
            overdueTask.Notes,
            today,
            null,
            TimeOfDaySlot.Morning,
            TaskPriority.High,
            RecurrenceMode.FixedSchedule,
            RecurrenceFrequency.Monthly,
            1,
            null,
            15,
            member.Id,
            categories[0].Id));
        convertRes.EnsureSuccessStatusCode();
        var converted = await convertRes.Content.ReadFromJsonAsync<TaskDto>(JsonOptions);
        Assert.NotNull(converted);
        Assert.False(converted.IsCompleted);
    }
}
