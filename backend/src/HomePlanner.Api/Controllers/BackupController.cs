using System.Text.Json;
using System.Text.Json.Serialization;
using HomePlanner.Api.Contracts;
using HomePlanner.Api.Domain.Entities;
using HomePlanner.Api.Domain.Services;
using HomePlanner.Api.Hubs;
using HomePlanner.Api.Infrastructure.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;

namespace HomePlanner.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public sealed class BackupController(AppDbContext db, PlannerSyncNotifier notifier) : ControllerBase
{
    private static readonly JsonSerializerOptions BackupJsonOptions = new(JsonSerializerDefaults.Web)
    {
        WriteIndented = true,
        Converters = { new JsonStringEnumConverter() }
    };

    [HttpGet("export")]
    public async Task<IActionResult> ExportJson(CancellationToken cancellationToken)
    {
        var settings = await db.HouseholdSettings.AsNoTracking().FirstAsync(cancellationToken);
        var members = await db.Members.AsNoTracking().OrderBy(m => m.SortOrder).ToListAsync(cancellationToken);
        var categories = await db.Categories.AsNoTracking().OrderBy(c => c.SortOrder).ToListAsync(cancellationToken);
        var tasks = await db.Tasks
            .AsNoTracking()
            .Include(t => t.AssignedMember)
            .Include(t => t.Category)
            .Include(t => t.Subtasks)
            .OrderBy(t => t.CreatedAtUtc)
            .ToListAsync(cancellationToken);
        var completions = await db.TaskCompletions
            .AsNoTracking()
            .Include(c => c.TaskItem)
            .ThenInclude(t => t.Category)
            .Include(c => c.CompletedByMember)
            .OrderByDescending(c => c.CompletedAtUtc)
            .ToListAsync(cancellationToken);
        var shopping = await db.ShoppingItems
            .AsNoTracking()
            .Include(s => s.AddedByMember)
            .OrderBy(s => s.CreatedAtUtc)
            .ToListAsync(cancellationToken);
        var notes = await db.HomeNotes
            .AsNoTracking()
            .Include(n => n.UpdatedByMember)
            .OrderByDescending(n => n.UpdatedAtUtc)
            .ToListAsync(cancellationToken);
        var bills = await db.BillReminders
            .AsNoTracking()
            .Include(b => b.AssignedMember)
            .OrderBy(b => b.NextDueDate)
            .ToListAsync(cancellationToken);
        var payments = await db.BillPayments
            .AsNoTracking()
            .Include(p => p.BillReminder)
            .Include(p => p.PaidByMember)
            .OrderByDescending(p => p.PaidAtUtc)
            .ToListAsync(cancellationToken);
        var meals = await db.MealPlans
            .AsNoTracking()
            .Include(m => m.AssignedMember)
            .OrderBy(m => m.Date)
            .ThenBy(m => m.MealSlot)
            .ToListAsync(cancellationToken);
        var inventory = await db.InventoryItems
            .AsNoTracking()
            .OrderBy(i => i.RoomOrLocation)
            .ThenBy(i => i.Name)
            .ToListAsync(cancellationToken);

        var snapshot = new HouseholdBackupDto(
            DateTimeOffset.UtcNow,
            settings.HouseholdName,
            members.Select(m => m.ToDto()).ToList(),
            categories.Select(c => c.ToDto()).ToList(),
            tasks.Select(t => t.ToDto()).ToList(),
            completions.Select(c => new TaskCompletionDto(
                c.Id,
                c.TaskItemId,
                c.TaskItem.Title,
                c.TaskItem.Category?.Name,
                c.TaskItem.Category?.ColorHex,
                c.CompletedByMemberId,
                c.CompletedByMember?.Name,
                c.CompletedByMember?.AvatarEmoji,
                c.ScheduledDate,
                c.CompletedDate,
                c.CompletedAtUtc,
                c.IsSkipped,
                c.Notes)).ToList(),
            shopping.Select(s => s.ToDto()).ToList(),
            notes.Select(n => n.ToDto()).ToList(),
            bills.Select(b => b.ToDto()).ToList(),
            payments.Select(p => p.ToDto()).ToList(),
            meals.Select(m => m.ToDto()).ToList(),
            inventory.Select(i => i.ToDto()).ToList());

        var bytes = JsonSerializer.SerializeToUtf8Bytes(snapshot, BackupJsonOptions);
        var fileName = $"homeplanner-backup-{DateOnly.FromDateTime(DateTime.Now):yyyy-MM-dd}.json";
        return File(bytes, "application/json", fileName);
    }

    [HttpPost("import")]
    public async Task<ActionResult<BackupImportResultDto>> ImportJson(
        [FromBody] HouseholdBackupDto backup,
        CancellationToken cancellationToken)
    {
        if (backup is null)
            return BadRequest(new { error = "Backup payload is required." });

        await using var tx = await db.Database.BeginTransactionAsync(cancellationToken);

        db.BillPayments.RemoveRange(db.BillPayments);
        db.BillReminders.RemoveRange(db.BillReminders);
        db.MealPlans.RemoveRange(db.MealPlans);
        db.InventoryItems.RemoveRange(db.InventoryItems);
        db.HomeNotes.RemoveRange(db.HomeNotes);
        db.ShoppingItems.RemoveRange(db.ShoppingItems);
        db.TaskCompletions.RemoveRange(db.TaskCompletions);
        db.TaskSubtasks.RemoveRange(db.TaskSubtasks);
        db.Tasks.RemoveRange(db.Tasks);
        db.Categories.RemoveRange(db.Categories);
        db.Members.RemoveRange(db.Members);
        await db.SaveChangesAsync(cancellationToken);

        var settings = await db.HouseholdSettings.FirstAsync(cancellationToken);
        if (!string.IsNullOrWhiteSpace(backup.HouseholdName))
        {
            settings.HouseholdName = backup.HouseholdName.Trim();
            settings.UpdatedAtUtc = DateTimeOffset.UtcNow;
        }

        var memberIds = new HashSet<Guid>();
        foreach (var m in backup.Members ?? [])
        {
            memberIds.Add(m.Id);
            db.Members.Add(new HouseholdMember
            {
                Id = m.Id,
                Name = m.Name,
                ColorHex = m.ColorHex,
                AvatarEmoji = m.AvatarEmoji,
                SortOrder = m.SortOrder,
                IsArchived = m.IsArchived
            });
        }

        var categoryIds = new HashSet<Guid>();
        foreach (var c in backup.Categories ?? [])
        {
            categoryIds.Add(c.Id);
            db.Categories.Add(new Category
            {
                Id = c.Id,
                Name = c.Name,
                ColorHex = c.ColorHex,
                Icon = c.Icon,
                SortOrder = c.SortOrder
            });
        }

        var taskIds = new HashSet<Guid>();
        foreach (var t in backup.Tasks ?? [])
        {
            taskIds.Add(t.Id);
            db.Tasks.Add(new TaskItem
            {
                Id = t.Id,
                Title = t.Title,
                Notes = t.Notes,
                DueDate = t.DueDate,
                DueTime = t.DueTime,
                TimeOfDay = t.TimeOfDay,
                Priority = t.Priority,
                RecurrenceMode = t.RecurrenceMode,
                RecurrenceFrequency = t.RecurrenceFrequency,
                RecurrenceInterval = Math.Max(1, t.RecurrenceInterval),
                RecurrenceDaysCsv = RecurrenceCalculator.FormatDaysCsv(t.RecurrenceDays),
                RecurrenceDayOfMonth = t.RecurrenceDayOfMonth,
                IsCompleted = t.IsCompleted,
                CompletedAtUtc = t.CompletedAtUtc,
                AssignedMemberId = t.AssignedMemberId is { } mid && memberIds.Contains(mid) ? mid : null,
                CategoryId = t.CategoryId is { } cid && categoryIds.Contains(cid) ? cid : null,
                CreatedAtUtc = t.CreatedAtUtc,
                UpdatedAtUtc = t.UpdatedAtUtc,
                Subtasks = (t.Subtasks ?? [])
                    .Select((s, idx) => new TaskSubtask
                    {
                        Id = s.Id == Guid.Empty ? Guid.NewGuid() : s.Id,
                        TaskItemId = t.Id,
                        Title = s.Title,
                        IsDone = s.IsDone,
                        SortOrder = idx
                    })
                    .ToList()
            });
        }

        foreach (var comp in backup.Completions ?? [])
        {
            if (!taskIds.Contains(comp.TaskItemId))
                continue;

            db.TaskCompletions.Add(new TaskCompletion
            {
                Id = comp.Id,
                TaskItemId = comp.TaskItemId,
                CompletedByMemberId = comp.CompletedByMemberId is { } mid && memberIds.Contains(mid) ? mid : null,
                ScheduledDate = comp.ScheduledDate,
                CompletedDate = comp.CompletedDate,
                CompletedAtUtc = comp.CompletedAtUtc,
                IsSkipped = comp.IsSkipped,
                Notes = comp.Notes
            });
        }

        foreach (var s in backup.ShoppingItems ?? [])
        {
            db.ShoppingItems.Add(new ShoppingItem
            {
                Id = s.Id,
                Name = s.Name,
                Quantity = s.Quantity,
                AisleOrCategory = s.AisleOrCategory,
                IsChecked = s.IsChecked,
                AddedByMemberId = s.AddedByMemberId is { } mid && memberIds.Contains(mid) ? mid : null,
                CheckedAtUtc = s.CheckedAtUtc,
                CreatedAtUtc = s.CreatedAtUtc
            });
        }

        foreach (var n in backup.Notes ?? [])
        {
            db.HomeNotes.Add(new HomeNote
            {
                Id = n.Id,
                Title = n.Title,
                Content = n.Content,
                BookmarkUrl = n.BookmarkUrl,
                Tag = n.Tag,
                IsPinned = n.IsPinned,
                UpdatedByMemberId = n.UpdatedByMemberId is { } mid && memberIds.Contains(mid) ? mid : null,
                CreatedAtUtc = n.CreatedAtUtc,
                UpdatedAtUtc = n.UpdatedAtUtc
            });
        }

        var billIds = new HashSet<Guid>();
        foreach (var b in backup.Bills ?? [])
        {
            billIds.Add(b.Id);
            db.BillReminders.Add(new BillReminder
            {
                Id = b.Id,
                Title = b.Title,
                VendorOrNotes = b.VendorOrNotes,
                Amount = b.Amount,
                CurrencySymbol = b.CurrencySymbol,
                Frequency = b.Frequency,
                Interval = Math.Max(1, b.Interval),
                NextDueDate = b.NextDueDate,
                AutoPay = b.AutoPay,
                IsArchived = b.IsArchived,
                AssignedMemberId = b.AssignedMemberId is { } mid && memberIds.Contains(mid) ? mid : null,
                CreatedAtUtc = b.CreatedAtUtc,
                UpdatedAtUtc = b.UpdatedAtUtc
            });
        }

        foreach (var p in backup.BillPayments ?? [])
        {
            if (!billIds.Contains(p.BillReminderId))
                continue;

            db.BillPayments.Add(new BillPayment
            {
                Id = p.Id,
                BillReminderId = p.BillReminderId,
                PaidByMemberId = p.PaidByMemberId is { } mid && memberIds.Contains(mid) ? mid : null,
                PaidAmount = p.PaidAmount,
                DueDateForCycle = p.DueDateForCycle,
                PaidDate = p.PaidDate,
                PaidAtUtc = p.PaidAtUtc,
                Notes = p.Notes
            });
        }

        foreach (var m in backup.Meals ?? [])
        {
            db.MealPlans.Add(new MealPlanEntry
            {
                Id = m.Id,
                Date = m.Date,
                MealSlot = m.MealSlot,
                Title = m.Title,
                Notes = m.Notes,
                IngredientsJson = JsonSerializer.Serialize(m.Ingredients ?? [], BackupJsonOptions),
                AssignedMemberId = m.AssignedMemberId is { } mid && memberIds.Contains(mid) ? mid : null,
                LastSentToShoppingAtUtc = m.SentToShoppingAtUtc,
                UpdatedAtUtc = m.UpdatedAtUtc
            });
        }

        foreach (var inv in backup.InventoryItems ?? [])
        {
            db.InventoryItems.Add(new InventoryItem
            {
                Id = inv.Id,
                Name = inv.Name,
                RoomOrLocation = inv.RoomOrLocation,
                BrandModel = inv.BrandModel,
                SerialNumber = inv.SerialNumber,
                PurchaseDate = inv.PurchaseDate,
                WarrantyExpiresOn = inv.WarrantyExpiresOn,
                NextMaintenanceDate = inv.NextMaintenanceDate,
                MaintenanceIntervalMonths = inv.MaintenanceIntervalMonths,
                Notes = inv.Notes,
                CreatedAtUtc = inv.CreatedAtUtc,
                UpdatedAtUtc = inv.UpdatedAtUtc
            });
        }

        await db.SaveChangesAsync(cancellationToken);
        await tx.CommitAsync(cancellationToken);

        await Task.WhenAll(
            notifier.NotifySettingsChangedAsync(cancellationToken),
            notifier.NotifyMembersChangedAsync(cancellationToken),
            notifier.NotifyCategoriesChangedAsync(cancellationToken),
            notifier.NotifyTasksChangedAsync(cancellationToken),
            notifier.NotifyShoppingChangedAsync(cancellationToken),
            notifier.NotifyNotesChangedAsync(cancellationToken),
            notifier.NotifyBillsChangedAsync(cancellationToken),
            notifier.NotifyMealsChangedAsync(cancellationToken),
            notifier.NotifyInventoryChangedAsync(cancellationToken));

        return Ok(new BackupImportResultDto(
            backup.Members?.Count ?? 0,
            backup.Categories?.Count ?? 0,
            backup.Tasks?.Count ?? 0,
            backup.ShoppingItems?.Count ?? 0,
            backup.Notes?.Count ?? 0,
            backup.Bills?.Count ?? 0,
            backup.Meals?.Count ?? 0,
            backup.InventoryItems?.Count ?? 0));
    }

    [HttpGet("sqlite")]
    public async Task<IActionResult> ExportSqlite(CancellationToken cancellationToken)
    {
        var sourceConnectionString = db.Database.GetConnectionString();
        if (string.IsNullOrWhiteSpace(sourceConnectionString))
            return BadRequest(new { error = "Database connection string is not configured." });

        var tempPath = Path.Combine(Path.GetTempPath(), $"homeplanner-backup-{Guid.NewGuid():N}.db");

        await using (var source = new SqliteConnection(sourceConnectionString))
        await using (var destination = new SqliteConnection($"Data Source={tempPath}"))
        {
            await source.OpenAsync(cancellationToken);
            await destination.OpenAsync(cancellationToken);
            source.BackupDatabase(destination);
            SqliteConnection.ClearPool(destination);
        }

        var stream = new FileStream(
            tempPath,
            FileMode.Open,
            FileAccess.Read,
            FileShare.Read,
            bufferSize: 16384,
            options: FileOptions.DeleteOnClose);

        var fileName = $"homeplanner-{DateOnly.FromDateTime(DateTime.Now):yyyy-MM-dd}.db";
        return File(stream, "application/octet-stream", fileName);
    }
}
