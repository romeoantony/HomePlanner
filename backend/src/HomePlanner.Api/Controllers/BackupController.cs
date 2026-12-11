using System.Text.Json;
using System.Text.Json.Serialization;
using HomePlanner.Api.Contracts;
using HomePlanner.Api.Infrastructure.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;

namespace HomePlanner.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public sealed class BackupController(AppDbContext db) : ControllerBase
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
            payments.Select(p => p.ToDto()).ToList());

        var bytes = JsonSerializer.SerializeToUtf8Bytes(snapshot, BackupJsonOptions);
        var fileName = $"homeplanner-backup-{DateOnly.FromDateTime(DateTime.Now):yyyy-MM-dd}.json";
        return File(bytes, "application/json", fileName);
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
