using HomePlanner.Api.Contracts;
using HomePlanner.Api.Domain;
using HomePlanner.Api.Domain.Entities;
using HomePlanner.Api.Hubs;
using HomePlanner.Api.Infrastructure.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace HomePlanner.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public sealed class InventoryController(AppDbContext db, PlannerSyncNotifier notifier) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<InventoryItemDto>>> GetAll(
        [FromQuery] string? search,
        [FromQuery] string? room,
        CancellationToken cancellationToken = default)
    {
        var query = db.InventoryItems.AsNoTracking().AsQueryable();

        if (!string.IsNullOrWhiteSpace(room))
        {
            var r = room.Trim();
            query = query.Where(i => i.RoomOrLocation == r);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLowerInvariant();
            query = query.Where(i =>
                i.Name.ToLower().Contains(term) ||
                (i.BrandModel != null && i.BrandModel.ToLower().Contains(term)) ||
                (i.SerialNumber != null && i.SerialNumber.ToLower().Contains(term)) ||
                (i.Notes != null && i.Notes.ToLower().Contains(term)));
        }

        var items = await query
            .OrderBy(i => i.RoomOrLocation)
            .ThenBy(i => i.Name)
            .ToListAsync(cancellationToken);

        return Ok(items.Select(i => i.ToDto()).ToList());
    }

    [HttpPost]
    public async Task<ActionResult<InventoryItemDto>> Create(
        [FromBody] UpsertInventoryItemRequest request,
        CancellationToken cancellationToken)
    {
        var now = DateTimeOffset.UtcNow;
        var item = new InventoryItem
        {
            Name = request.Name.Trim(),
            RoomOrLocation = string.IsNullOrWhiteSpace(request.RoomOrLocation) ? "Kitchen" : request.RoomOrLocation.Trim(),
            BrandModel = string.IsNullOrWhiteSpace(request.BrandModel) ? null : request.BrandModel.Trim(),
            SerialNumber = string.IsNullOrWhiteSpace(request.SerialNumber) ? null : request.SerialNumber.Trim(),
            PurchaseDate = request.PurchaseDate,
            WarrantyExpiresOn = request.WarrantyExpiresOn,
            NextMaintenanceDate = request.NextMaintenanceDate,
            MaintenanceIntervalMonths = request.MaintenanceIntervalMonths,
            Notes = string.IsNullOrWhiteSpace(request.Notes) ? null : request.Notes.Trim(),
            CreatedAtUtc = now,
            UpdatedAtUtc = now
        };

        db.InventoryItems.Add(item);
        await db.SaveChangesAsync(cancellationToken);
        await notifier.NotifyInventoryChangedAsync(cancellationToken);

        return CreatedAtAction(nameof(GetAll), new { id = item.Id }, item.ToDto());
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<InventoryItemDto>> Update(
        Guid id,
        [FromBody] UpsertInventoryItemRequest request,
        CancellationToken cancellationToken)
    {
        var item = await db.InventoryItems.FirstOrDefaultAsync(i => i.Id == id, cancellationToken);
        if (item is null)
            return NotFound();

        item.Name = request.Name.Trim();
        item.RoomOrLocation = string.IsNullOrWhiteSpace(request.RoomOrLocation) ? "Kitchen" : request.RoomOrLocation.Trim();
        item.BrandModel = string.IsNullOrWhiteSpace(request.BrandModel) ? null : request.BrandModel.Trim();
        item.SerialNumber = string.IsNullOrWhiteSpace(request.SerialNumber) ? null : request.SerialNumber.Trim();
        item.PurchaseDate = request.PurchaseDate;
        item.WarrantyExpiresOn = request.WarrantyExpiresOn;
        item.NextMaintenanceDate = request.NextMaintenanceDate;
        item.MaintenanceIntervalMonths = request.MaintenanceIntervalMonths;
        item.Notes = string.IsNullOrWhiteSpace(request.Notes) ? null : request.Notes.Trim();
        item.UpdatedAtUtc = DateTimeOffset.UtcNow;

        await db.SaveChangesAsync(cancellationToken);
        await notifier.NotifyInventoryChangedAsync(cancellationToken);

        return Ok(item.ToDto());
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(Guid id, CancellationToken cancellationToken)
    {
        var item = await db.InventoryItems.FirstOrDefaultAsync(i => i.Id == id, cancellationToken);
        if (item is null)
            return NotFound();

        db.InventoryItems.Remove(item);
        await db.SaveChangesAsync(cancellationToken);
        await notifier.NotifyInventoryChangedAsync(cancellationToken);

        return NoContent();
    }

    [HttpPost("{id:guid}/create-task")]
    public async Task<ActionResult<TaskDto>> CreateMaintenanceTask(
        Guid id,
        [FromQuery] Guid? memberId = null,
        CancellationToken cancellationToken = default)
    {
        var item = await db.InventoryItems.AsNoTracking().FirstOrDefaultAsync(i => i.Id == id, cancellationToken);
        if (item is null)
            return NotFound();

        var homeCategory = await db.Categories
            .AsNoTracking()
            .OrderBy(c => c.SortOrder)
            .FirstOrDefaultAsync(c => c.Name == "Home", cancellationToken);

        var now = DateTimeOffset.UtcNow;
        var interval = item.MaintenanceIntervalMonths;
        var task = new TaskItem
        {
            Title = $"Service {item.Name}",
            Notes = string.Join(" · ", new[] { item.RoomOrLocation, item.BrandModel, item.Notes }.Where(s => !string.IsNullOrWhiteSpace(s))),
            DueDate = item.NextMaintenanceDate ?? DateOnly.FromDateTime(DateTime.Now),
            TimeOfDay = TimeOfDaySlot.Anytime,
            Priority = TaskPriority.Medium,
            RecurrenceMode = interval.HasValue ? RecurrenceMode.AfterCompletion : RecurrenceMode.None,
            RecurrenceFrequency = RecurrenceFrequency.Monthly,
            RecurrenceInterval = interval ?? 1,
            AssignedMemberId = memberId,
            CategoryId = homeCategory?.Id,
            CreatedAtUtc = now,
            UpdatedAtUtc = now
        };

        db.Tasks.Add(task);
        await db.SaveChangesAsync(cancellationToken);
        await db.Entry(task).Reference(t => t.AssignedMember).LoadAsync(cancellationToken);
        await db.Entry(task).Reference(t => t.Category).LoadAsync(cancellationToken);
        await notifier.NotifyTasksChangedAsync(cancellationToken);

        return Ok(task.ToDto());
    }
}
