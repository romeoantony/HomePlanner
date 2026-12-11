using HomePlanner.Api.Contracts;
using HomePlanner.Api.Domain;
using HomePlanner.Api.Hubs;
using HomePlanner.Api.Infrastructure.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace HomePlanner.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public sealed class HistoryController(AppDbContext db, PlannerSyncNotifier notifier) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<TaskCompletionDto>>> GetRecent(
        [FromQuery] Guid? memberId,
        [FromQuery] Guid? taskId,
        [FromQuery] int limit = 50,
        CancellationToken cancellationToken = default)
    {
        var take = Math.Clamp(limit, 1, 200);

        var query = db.TaskCompletions
            .AsNoTracking()
            .Include(c => c.TaskItem)
            .ThenInclude(t => t.Category)
            .Include(c => c.CompletedByMember)
            .AsQueryable();

        if (memberId.HasValue)
            query = query.Where(c => c.CompletedByMemberId == memberId.Value);

        if (taskId.HasValue)
            query = query.Where(c => c.TaskItemId == taskId.Value);

        var items = await query
            .OrderByDescending(c => c.CompletedAtUtc)
            .Take(take)
            .Select(c => new TaskCompletionDto(
                c.Id,
                c.TaskItemId,
                c.TaskItem.Title,
                c.TaskItem.Category != null ? c.TaskItem.Category.Name : null,
                c.TaskItem.Category != null ? c.TaskItem.Category.ColorHex : null,
                c.CompletedByMemberId,
                c.CompletedByMember != null ? c.CompletedByMember.Name : null,
                c.CompletedByMember != null ? c.CompletedByMember.AvatarEmoji : null,
                c.ScheduledDate,
                c.CompletedDate,
                c.CompletedAtUtc,
                c.IsSkipped,
                c.Notes))
            .ToListAsync(cancellationToken);

        return Ok(items);
    }

    [HttpGet("stats")]
    public async Task<ActionResult<HistoryStatsDto>> GetStats(
        [FromQuery] DateOnly? today,
        CancellationToken cancellationToken = default)
    {
        var targetToday = today ?? DateOnly.FromDateTime(DateTime.Now);
        var weekStart = targetToday.AddDays(-6);

        var weekCompletions = await db.TaskCompletions
            .AsNoTracking()
            .Include(c => c.CompletedByMember)
            .Include(c => c.TaskItem)
            .Where(c => c.CompletedDate >= weekStart && c.CompletedDate <= targetToday)
            .ToListAsync(cancellationToken);

        var completedThisWeek = weekCompletions.Count(c => !c.IsSkipped);
        var skippedThisWeek = weekCompletions.Count(c => c.IsSkipped);

        var activeTasksCount = await db.Tasks.CountAsync(t => !t.IsCompleted, cancellationToken);
        var overdueCount = await db.Tasks.CountAsync(
            t => !t.IsCompleted && t.DueDate != null && t.DueDate < targetToday,
            cancellationToken);

        var members = await db.Members.AsNoTracking().Where(m => !m.IsArchived).OrderBy(m => m.SortOrder).ToListAsync(cancellationToken);
        var memberCounts = weekCompletions
            .Where(c => !c.IsSkipped)
            .GroupBy(c => c.CompletedByMemberId)
            .ToDictionary(g => g.Key ?? Guid.Empty, g => g.Count());

        var memberBreakdown = members
            .Select(m => new MemberStatDto(
                m.Id,
                m.Name,
                m.AvatarEmoji,
                m.ColorHex,
                memberCounts.GetValueOrDefault(m.Id, 0)))
            .ToList();

        if (memberCounts.TryGetValue(Guid.Empty, out var unassignedCount) && unassignedCount > 0)
        {
            memberBreakdown.Add(new MemberStatDto(null, "Anyone", "🏠", "#64748B", unassignedCount));
        }

        var routines = await db.Tasks
            .AsNoTracking()
            .Where(t => t.RecurrenceMode != RecurrenceMode.None)
            .Include(t => t.Completions)
            .OrderBy(t => t.Title)
            .ToListAsync(cancellationToken);

        var routineBreakdown = routines
            .Select(r => new RoutineStatDto(
                r.Id,
                r.Title,
                r.Completions.Count(c => !c.IsSkipped),
                r.Completions.Count(c => c.IsSkipped),
                r.Completions.Where(c => !c.IsSkipped).OrderByDescending(c => c.CompletedDate).Select(c => (DateOnly?)c.CompletedDate).FirstOrDefault()))
            .OrderByDescending(r => r.CompletedCount)
            .ThenBy(r => r.Title, StringComparer.OrdinalIgnoreCase)
            .ToList();

        return Ok(new HistoryStatsDto(
            completedThisWeek,
            skippedThisWeek,
            activeTasksCount,
            overdueCount,
            memberBreakdown,
            routineBreakdown));
    }

    [HttpDelete("{completionId:guid}")]
    public async Task<IActionResult> UndoCompletion(Guid completionId, CancellationToken cancellationToken)
    {
        var completion = await db.TaskCompletions
            .Include(c => c.TaskItem)
            .FirstOrDefaultAsync(c => c.Id == completionId, cancellationToken);

        if (completion is null)
            return NotFound();

        var latestCompletionId = await db.TaskCompletions
            .Where(c => c.TaskItemId == completion.TaskItemId)
            .OrderByDescending(c => c.CompletedAtUtc)
            .ThenByDescending(c => c.Id)
            .Select(c => c.Id)
            .FirstOrDefaultAsync(cancellationToken);

        if (latestCompletionId == completion.Id)
        {
            var task = completion.TaskItem;
            if (task.RecurrenceMode == RecurrenceMode.None)
            {
                task.IsCompleted = false;
                task.CompletedAtUtc = null;
            }
            else if (completion.ScheduledDate.HasValue)
            {
                task.DueDate = completion.ScheduledDate;
                task.IsCompleted = false;
                task.CompletedAtUtc = null;
            }

            task.UpdatedAtUtc = DateTimeOffset.UtcNow;
        }

        db.TaskCompletions.Remove(completion);
        await db.SaveChangesAsync(cancellationToken);
        await notifier.NotifyTasksChangedAsync(cancellationToken);

        return NoContent();
    }
}
