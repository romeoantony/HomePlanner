using HomePlanner.Api.Contracts;
using HomePlanner.Api.Domain.Entities;
using HomePlanner.Api.Hubs;
using HomePlanner.Api.Infrastructure.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace HomePlanner.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public sealed class CategoriesController(AppDbContext db, PlannerSyncNotifier notifier) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<CategoryDto>>> GetAll(CancellationToken cancellationToken)
    {
        var categories = await db.Categories
            .AsNoTracking()
            .OrderBy(c => c.SortOrder)
            .ThenBy(c => c.Name)
            .Select(c => c.ToDto())
            .ToListAsync(cancellationToken);

        return Ok(categories);
    }

    [HttpPost]
    public async Task<ActionResult<CategoryDto>> Create(
        [FromBody] UpsertCategoryRequest request,
        CancellationToken cancellationToken)
    {
        var maxOrder = await db.Categories.MaxAsync(c => (int?)c.SortOrder, cancellationToken) ?? 0;
        var category = new Category
        {
            Name = request.Name.Trim(),
            ColorHex = string.IsNullOrWhiteSpace(request.ColorHex) ? "#0D9488" : request.ColorHex.Trim(),
            Icon = string.IsNullOrWhiteSpace(request.Icon) ? "tag" : request.Icon.Trim(),
            SortOrder = request.SortOrder ?? (maxOrder + 1)
        };

        db.Categories.Add(category);
        await db.SaveChangesAsync(cancellationToken);
        await notifier.NotifyCategoriesChangedAsync(cancellationToken);

        return CreatedAtAction(nameof(GetAll), new { id = category.Id }, category.ToDto());
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<CategoryDto>> Update(
        Guid id,
        [FromBody] UpsertCategoryRequest request,
        CancellationToken cancellationToken)
    {
        var category = await db.Categories.FirstOrDefaultAsync(c => c.Id == id, cancellationToken);
        if (category is null)
            return NotFound();

        category.Name = request.Name.Trim();
        if (!string.IsNullOrWhiteSpace(request.ColorHex))
            category.ColorHex = request.ColorHex.Trim();
        if (!string.IsNullOrWhiteSpace(request.Icon))
            category.Icon = request.Icon.Trim();
        if (request.SortOrder.HasValue)
            category.SortOrder = request.SortOrder.Value;

        await db.SaveChangesAsync(cancellationToken);
        await notifier.NotifyCategoriesChangedAsync(cancellationToken);
        await notifier.NotifyTasksChangedAsync(cancellationToken);

        return Ok(category.ToDto());
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(Guid id, CancellationToken cancellationToken)
    {
        var category = await db.Categories.FirstOrDefaultAsync(c => c.Id == id, cancellationToken);
        if (category is null)
            return NotFound();

        db.Categories.Remove(category);
        await db.SaveChangesAsync(cancellationToken);
        await notifier.NotifyCategoriesChangedAsync(cancellationToken);
        await notifier.NotifyTasksChangedAsync(cancellationToken);

        return NoContent();
    }
}
