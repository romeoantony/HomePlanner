using HomePlanner.Api.Contracts;
using HomePlanner.Api.Domain;
using HomePlanner.Api.Domain.Entities;
using HomePlanner.Api.Domain.Services;
using HomePlanner.Api.Hubs;
using HomePlanner.Api.Infrastructure.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace HomePlanner.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public sealed class TasksController(AppDbContext db, PlannerSyncNotifier notifier) : ControllerBase
{
    public sealed record RescheduleTaskRequest(DateOnly? DueDate);

    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<TaskDto>>> GetAll(
        [FromQuery] string? search,
        [FromQuery] Guid? memberId,
        [FromQuery] Guid? categoryId,
        [FromQuery] TaskPriority? priority,
        [FromQuery] bool? recurringOnly,
        [FromQuery] string status = "active",
        CancellationToken cancellationToken = default)
    {
        var query = db.Tasks
            .AsNoTracking()
            .Include(t => t.AssignedMember)
            .Include(t => t.Category)
            .Include(t => t.Subtasks)
            .AsQueryable();

        query = status.ToLowerInvariant() switch
        {
            "completed" => query.Where(t => t.IsCompleted),
            "all" => query,
            _ => query.Where(t => !t.IsCompleted)
        };

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLowerInvariant();
            query = query.Where(t =>
                t.Title.ToLower().Contains(term) ||
                (t.Notes != null && t.Notes.ToLower().Contains(term)));
        }

        if (memberId.HasValue)
            query = query.Where(t => t.AssignedMemberId == memberId.Value);

        if (categoryId.HasValue)
            query = query.Where(t => t.CategoryId == categoryId.Value);

        if (priority.HasValue)
            query = query.Where(t => t.Priority == priority.Value);

        if (recurringOnly == true)
            query = query.Where(t => t.RecurrenceMode != RecurrenceMode.None);
        else if (recurringOnly == false)
            query = query.Where(t => t.RecurrenceMode == RecurrenceMode.None);

        var items = await query.ToListAsync(cancellationToken);

        var ordered = items
            .OrderBy(t => t.IsCompleted)
            .ThenBy(t => t.DueDate ?? DateOnly.MaxValue)
            .ThenBy(t => t.TimeOfDay)
            .ThenBy(t => t.DueTime ?? TimeOnly.MaxValue)
            .ThenByDescending(t => t.Priority)
            .ThenBy(t => t.Title, StringComparer.OrdinalIgnoreCase)
            .Select(t => t.ToDto())
            .ToList();

        return Ok(ordered);
    }

    [HttpGet("today")]
    public async Task<ActionResult<TodayPlannerDto>> GetToday(
        [FromQuery] DateOnly? today,
        [FromQuery] Guid? memberId,
        CancellationToken cancellationToken = default)
    {
        var targetToday = today ?? DateOnly.FromDateTime(DateTime.Now);

        var activeQuery = db.Tasks
            .AsNoTracking()
            .Include(t => t.AssignedMember)
            .Include(t => t.Category)
            .Include(t => t.Subtasks)
            .Where(t => !t.IsCompleted && t.DueDate != null && t.DueDate <= targetToday);

        if (memberId.HasValue)
            activeQuery = activeQuery.Where(t => t.AssignedMemberId == memberId.Value);

        var activeTasks = await activeQuery.ToListAsync(cancellationToken);

        var overdue = activeTasks
            .Where(t => t.DueDate < targetToday)
            .OrderBy(t => t.DueDate)
            .ThenByDescending(t => t.Priority)
            .ThenBy(t => t.Title, StringComparer.OrdinalIgnoreCase)
            .Select(t => t.ToDto())
            .ToList();

        var todayTasks = activeTasks
            .Where(t => t.DueDate == targetToday)
            .OrderBy(t => t.TimeOfDay)
            .ThenBy(t => t.DueTime ?? TimeOnly.MaxValue)
            .ThenByDescending(t => t.Priority)
            .ThenBy(t => t.Title, StringComparer.OrdinalIgnoreCase)
            .Select(t => t.ToDto())
            .ToList();

        var completionsQuery = db.TaskCompletions
            .AsNoTracking()
            .Where(c => !c.IsSkipped && c.CompletedDate == targetToday);

        if (memberId.HasValue)
            completionsQuery = completionsQuery.Where(c => c.CompletedByMemberId == memberId.Value);

        var completedTodayCount = await completionsQuery.CountAsync(cancellationToken);

        return Ok(new TodayPlannerDto(targetToday, overdue, todayTasks, completedTodayCount));
    }

    [HttpGet("upcoming")]
    public async Task<ActionResult<IReadOnlyList<UpcomingDayDto>>> GetUpcoming(
        [FromQuery] DateOnly? today,
        [FromQuery] int days = 7,
        [FromQuery] Guid? memberId = null,
        CancellationToken cancellationToken = default)
    {
        var targetToday = today ?? DateOnly.FromDateTime(DateTime.Now);
        var windowDays = Math.Clamp(days, 1, 30);
        var rangeStart = targetToday.AddDays(1);
        var rangeEnd = targetToday.AddDays(windowDays);

        var query = db.Tasks
            .AsNoTracking()
            .Include(t => t.AssignedMember)
            .Include(t => t.Category)
            .Include(t => t.Subtasks)
            .Where(t => !t.IsCompleted);

        if (memberId.HasValue)
            query = query.Where(t => t.AssignedMemberId == memberId.Value);

        var tasks = await query.ToListAsync(cancellationToken);

        var dayBuckets = new Dictionary<DateOnly, List<UpcomingItemDto>>();
        for (var i = 0; i < windowDays; i++)
            dayBuckets[rangeStart.AddDays(i)] = [];

        foreach (var task in tasks)
        {
            var occurrences = RecurrenceCalculator.GetProjectedOccurrences(task, rangeStart, rangeEnd);
            if (occurrences.Count == 0)
                continue;

            var dto = task.ToDto();
            foreach (var occ in occurrences)
            {
                if (dayBuckets.TryGetValue(occ, out var list))
                {
                    var isProjected = task.DueDate != occ;
                    list.Add(new UpcomingItemDto(dto, occ, isProjected));
                }
            }
        }

        var result = dayBuckets
            .OrderBy(kv => kv.Key)
            .Select(kv => new UpcomingDayDto(
                kv.Key,
                kv.Value
                    .OrderBy(i => i.Task.TimeOfDay)
                    .ThenBy(i => i.Task.DueTime ?? TimeOnly.MaxValue)
                    .ThenByDescending(i => i.Task.Priority)
                    .ThenBy(i => i.Task.Title, StringComparer.OrdinalIgnoreCase)
                    .ToList()))
            .ToList();

        return Ok(result);
    }

    [HttpPost]
    public async Task<ActionResult<TaskDto>> Create(
        [FromBody] UpsertTaskRequest request,
        CancellationToken cancellationToken)
    {
        var validationError = await ValidateReferencesAsync(request.AssignedMemberId, request.CategoryId, cancellationToken);
        if (validationError is not null)
            return BadRequest(new { error = validationError });

        var now = DateTimeOffset.UtcNow;
        var defaultDueDate = request.DueDate ?? (request.RecurrenceMode != RecurrenceMode.None
            ? DateOnly.FromDateTime(DateTime.Now)
            : null);

        var task = new TaskItem
        {
            Title = request.Title.Trim(),
            Notes = string.IsNullOrWhiteSpace(request.Notes) ? null : request.Notes.Trim(),
            DueDate = defaultDueDate,
            DueTime = request.DueTime,
            TimeOfDay = request.TimeOfDay,
            Priority = request.Priority,
            RecurrenceMode = request.RecurrenceMode,
            RecurrenceFrequency = request.RecurrenceFrequency,
            RecurrenceInterval = Math.Max(1, request.RecurrenceInterval),
            RecurrenceDaysCsv = RecurrenceCalculator.FormatDaysCsv(request.RecurrenceDays),
            RecurrenceDayOfMonth = request.RecurrenceDayOfMonth,
            AssignedMemberId = request.AssignedMemberId,
            CategoryId = request.CategoryId,
            CreatedAtUtc = now,
            UpdatedAtUtc = now,
            Subtasks = (request.Subtasks ?? [])
                .Where(s => !string.IsNullOrWhiteSpace(s.Title))
                .Select((s, index) => new TaskSubtask
                {
                    Title = s.Title.Trim(),
                    IsDone = s.IsDone,
                    SortOrder = index
                })
                .ToList()
        };

        db.Tasks.Add(task);
        await db.SaveChangesAsync(cancellationToken);
        await db.Entry(task).Reference(t => t.AssignedMember).LoadAsync(cancellationToken);
        await db.Entry(task).Reference(t => t.Category).LoadAsync(cancellationToken);
        await notifier.NotifyTasksChangedAsync(cancellationToken);

        return CreatedAtAction(nameof(GetAll), new { id = task.Id }, task.ToDto());
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<TaskDto>> Update(
        Guid id,
        [FromBody] UpsertTaskRequest request,
        CancellationToken cancellationToken)
    {
        var task = await db.Tasks
            .Include(t => t.AssignedMember)
            .Include(t => t.Category)
            .Include(t => t.Subtasks)
            .FirstOrDefaultAsync(t => t.Id == id, cancellationToken);

        if (task is null)
            return NotFound();

        var validationError = await ValidateReferencesAsync(request.AssignedMemberId, request.CategoryId, cancellationToken);
        if (validationError is not null)
            return BadRequest(new { error = validationError });

        task.Title = request.Title.Trim();
        task.Notes = string.IsNullOrWhiteSpace(request.Notes) ? null : request.Notes.Trim();
        task.DueDate = request.DueDate ?? (request.RecurrenceMode != RecurrenceMode.None
            ? DateOnly.FromDateTime(DateTime.Now)
            : null);
        task.DueTime = request.DueTime;
        task.TimeOfDay = request.TimeOfDay;
        task.Priority = request.Priority;
        task.RecurrenceMode = request.RecurrenceMode;
        task.RecurrenceFrequency = request.RecurrenceFrequency;
        task.RecurrenceInterval = Math.Max(1, request.RecurrenceInterval);
        task.RecurrenceDaysCsv = RecurrenceCalculator.FormatDaysCsv(request.RecurrenceDays);
        task.RecurrenceDayOfMonth = request.RecurrenceDayOfMonth;
        task.AssignedMemberId = request.AssignedMemberId;
        task.CategoryId = request.CategoryId;
        if (task.RecurrenceMode != RecurrenceMode.None && task.IsCompleted)
        {
            task.IsCompleted = false;
            task.CompletedAtUtc = null;
        }
        if (request.Subtasks is not null)
        {
            db.TaskSubtasks.RemoveRange(task.Subtasks);
            task.Subtasks.Clear();
            var order = 0;
            foreach (var sub in request.Subtasks.Where(s => !string.IsNullOrWhiteSpace(s.Title)))
            {
                var createdSub = new TaskSubtask
                {
                    TaskItemId = task.Id,
                    Title = sub.Title.Trim(),
                    IsDone = sub.IsDone,
                    SortOrder = order++
                };
                db.TaskSubtasks.Add(createdSub);
                task.Subtasks.Add(createdSub);
            }
        }
        task.UpdatedAtUtc = DateTimeOffset.UtcNow;

        await db.SaveChangesAsync(cancellationToken);
        await db.Entry(task).Reference(t => t.AssignedMember).LoadAsync(cancellationToken);
        await db.Entry(task).Reference(t => t.Category).LoadAsync(cancellationToken);
        await notifier.NotifyTasksChangedAsync(cancellationToken);

        return Ok(task.ToDto());
    }

    [HttpPost("{id:guid}/reschedule")]
    public async Task<ActionResult<TaskDto>> Reschedule(
        Guid id,
        [FromBody] RescheduleTaskRequest request,
        CancellationToken cancellationToken)
    {
        var task = await db.Tasks
            .Include(t => t.AssignedMember)
            .Include(t => t.Category)
            .Include(t => t.Subtasks)
            .FirstOrDefaultAsync(t => t.Id == id, cancellationToken);

        if (task is null)
            return NotFound();

        task.DueDate = request.DueDate;
        task.UpdatedAtUtc = DateTimeOffset.UtcNow;

        await db.SaveChangesAsync(cancellationToken);
        await notifier.NotifyTasksChangedAsync(cancellationToken);

        return Ok(task.ToDto());
    }

    [HttpPost("{id:guid}/subtasks/{subtaskId:guid}/toggle")]
    public async Task<ActionResult<TaskDto>> ToggleSubtask(
        Guid id,
        Guid subtaskId,
        CancellationToken cancellationToken)
    {
        var task = await db.Tasks
            .Include(t => t.AssignedMember)
            .Include(t => t.Category)
            .Include(t => t.Subtasks)
            .FirstOrDefaultAsync(t => t.Id == id, cancellationToken);

        if (task is null)
            return NotFound();

        var subtask = task.Subtasks.FirstOrDefault(s => s.Id == subtaskId);
        if (subtask is null)
            return NotFound();

        subtask.IsDone = !subtask.IsDone;
        task.UpdatedAtUtc = DateTimeOffset.UtcNow;

        await db.SaveChangesAsync(cancellationToken);
        await notifier.NotifyTasksChangedAsync(cancellationToken);

        return Ok(task.ToDto());
    }

    [HttpPost("{id:guid}/complete")]
    public async Task<ActionResult<TaskActionResultDto>> Complete(
        Guid id,
        [FromBody] CompleteTaskRequest? request,
        CancellationToken cancellationToken)
    {
        return await HandleCompletionOrSkipAsync(id, request, isSkipped: false, cancellationToken);
    }

    [HttpPost("{id:guid}/skip")]
    public async Task<ActionResult<TaskActionResultDto>> Skip(
        Guid id,
        [FromBody] CompleteTaskRequest? request,
        CancellationToken cancellationToken)
    {
        return await HandleCompletionOrSkipAsync(id, request, isSkipped: true, cancellationToken);
    }

    [HttpPost("{id:guid}/reopen")]
    public async Task<ActionResult<TaskDto>> Reopen(Guid id, CancellationToken cancellationToken)
    {
        var task = await db.Tasks
            .Include(t => t.AssignedMember)
            .Include(t => t.Category)
            .Include(t => t.Subtasks)
            .FirstOrDefaultAsync(t => t.Id == id, cancellationToken);

        if (task is null)
            return NotFound();

        task.IsCompleted = false;
        task.CompletedAtUtc = null;
        task.UpdatedAtUtc = DateTimeOffset.UtcNow;

        await db.SaveChangesAsync(cancellationToken);
        await notifier.NotifyTasksChangedAsync(cancellationToken);

        return Ok(task.ToDto());
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(Guid id, CancellationToken cancellationToken)
    {
        var task = await db.Tasks.FirstOrDefaultAsync(t => t.Id == id, cancellationToken);
        if (task is null)
            return NotFound();

        db.Tasks.Remove(task);
        await db.SaveChangesAsync(cancellationToken);
        await notifier.NotifyTasksChangedAsync(cancellationToken);

        return NoContent();
    }

    private async Task<ActionResult<TaskActionResultDto>> HandleCompletionOrSkipAsync(
        Guid id,
        CompleteTaskRequest? request,
        bool isSkipped,
        CancellationToken cancellationToken)
    {
        var task = await db.Tasks
            .Include(t => t.AssignedMember)
            .Include(t => t.Category)
            .Include(t => t.Subtasks)
            .FirstOrDefaultAsync(t => t.Id == id, cancellationToken);

        if (task is null)
            return NotFound();

        if (isSkipped && task.RecurrenceMode == RecurrenceMode.None)
            return BadRequest(new { error = "Only recurring tasks can be skipped." });

        if (!isSkipped && task.RecurrenceMode == RecurrenceMode.None && task.IsCompleted)
            return Conflict(new { error = "Task is already completed." });

        if (request?.MemberId is { } memberId && !await db.Members.AnyAsync(m => m.Id == memberId, cancellationToken))
            return BadRequest(new { error = "Selected household member was not found." });

        var now = DateTimeOffset.UtcNow;
        var actionDate = request?.ActionDate ?? DateOnly.FromDateTime(DateTime.Now);

        var completion = new TaskCompletion
        {
            TaskItemId = task.Id,
            CompletedByMemberId = request?.MemberId ?? task.AssignedMemberId,
            ScheduledDate = task.DueDate,
            CompletedDate = actionDate,
            CompletedAtUtc = now,
            IsSkipped = isSkipped,
            Notes = string.IsNullOrWhiteSpace(request?.Notes) ? null : request!.Notes.Trim()
        };

        db.TaskCompletions.Add(completion);

        if (task.RecurrenceMode == RecurrenceMode.None)
        {
            task.IsCompleted = true;
            task.CompletedAtUtc = now;
        }
        else
        {
            task.DueDate = RecurrenceCalculator.ComputeNextDueDate(task, actionDate);
            task.IsCompleted = false;
            task.CompletedAtUtc = null;
            task.LastNotifiedDate = null;
            task.LastNotifiedTime = null;
            foreach (var sub in task.Subtasks)
                sub.IsDone = false;
        }

        task.UpdatedAtUtc = now;
        await db.SaveChangesAsync(cancellationToken);
        await notifier.NotifyTasksChangedAsync(cancellationToken);

        return Ok(new TaskActionResultDto(task.ToDto(), completion.Id));
    }

    private async Task<string?> ValidateReferencesAsync(
        Guid? assignedMemberId,
        Guid? categoryId,
        CancellationToken cancellationToken)
    {
        if (assignedMemberId.HasValue && !await db.Members.AnyAsync(m => m.Id == assignedMemberId.Value, cancellationToken))
            return "Assigned household member was not found.";

        if (categoryId.HasValue && !await db.Categories.AnyAsync(c => c.Id == categoryId.Value, cancellationToken))
            return "Selected category was not found.";

        return null;
    }
}
