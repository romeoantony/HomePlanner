using HomePlanner.Api.Contracts;
using HomePlanner.Api.Domain.Entities;
using HomePlanner.Api.Hubs;
using HomePlanner.Api.Infrastructure.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace HomePlanner.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public sealed class ShoppingController(AppDbContext db, PlannerSyncNotifier notifier) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<ShoppingItemDto>>> GetAll(CancellationToken cancellationToken)
    {
        var items = await db.ShoppingItems
            .AsNoTracking()
            .Include(x => x.AddedByMember)
            .OrderBy(x => x.IsChecked)
            .ThenBy(x => x.AisleOrCategory)
            .ThenByDescending(x => x.CreatedAtUtc)
            .ToListAsync(cancellationToken);

        return Ok(items.Select(x => x.ToDto()).ToList());
    }

    [HttpPost]
    public async Task<ActionResult<ShoppingItemDto>> Create(
        [FromBody] UpsertShoppingItemRequest request,
        CancellationToken cancellationToken)
    {
        if (request.AddedByMemberId.HasValue &&
            !await db.Members.AnyAsync(m => m.Id == request.AddedByMemberId.Value, cancellationToken))
        {
            return BadRequest(new { error = "Selected household member was not found." });
        }

        var item = new ShoppingItem
        {
            Name = request.Name.Trim(),
            Quantity = string.IsNullOrWhiteSpace(request.Quantity) ? null : request.Quantity.Trim(),
            AisleOrCategory = string.IsNullOrWhiteSpace(request.AisleOrCategory)
                ? "Groceries"
                : request.AisleOrCategory.Trim(),
            AddedByMemberId = request.AddedByMemberId,
            CreatedAtUtc = DateTimeOffset.UtcNow
        };

        db.ShoppingItems.Add(item);
        await db.SaveChangesAsync(cancellationToken);
        await db.Entry(item).Reference(x => x.AddedByMember).LoadAsync(cancellationToken);
        await notifier.NotifyShoppingChangedAsync(cancellationToken);

        return CreatedAtAction(nameof(GetAll), new { id = item.Id }, item.ToDto());
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<ShoppingItemDto>> Update(
        Guid id,
        [FromBody] UpsertShoppingItemRequest request,
        CancellationToken cancellationToken)
    {
        var item = await db.ShoppingItems
            .Include(x => x.AddedByMember)
            .FirstOrDefaultAsync(x => x.Id == id, cancellationToken);

        if (item is null)
            return NotFound();

        item.Name = request.Name.Trim();
        item.Quantity = string.IsNullOrWhiteSpace(request.Quantity) ? null : request.Quantity.Trim();
        item.AisleOrCategory = string.IsNullOrWhiteSpace(request.AisleOrCategory)
            ? "Groceries"
            : request.AisleOrCategory.Trim();

        await db.SaveChangesAsync(cancellationToken);
        await notifier.NotifyShoppingChangedAsync(cancellationToken);

        return Ok(item.ToDto());
    }

    [HttpPost("{id:guid}/toggle")]
    public async Task<ActionResult<ShoppingItemDto>> Toggle(Guid id, CancellationToken cancellationToken)
    {
        var item = await db.ShoppingItems
            .Include(x => x.AddedByMember)
            .FirstOrDefaultAsync(x => x.Id == id, cancellationToken);

        if (item is null)
            return NotFound();

        item.IsChecked = !item.IsChecked;
        item.CheckedAtUtc = item.IsChecked ? DateTimeOffset.UtcNow : null;

        await db.SaveChangesAsync(cancellationToken);
        await notifier.NotifyShoppingChangedAsync(cancellationToken);

        return Ok(item.ToDto());
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(Guid id, CancellationToken cancellationToken)
    {
        var item = await db.ShoppingItems.FirstOrDefaultAsync(x => x.Id == id, cancellationToken);
        if (item is null)
            return NotFound();

        db.ShoppingItems.Remove(item);
        await db.SaveChangesAsync(cancellationToken);
        await notifier.NotifyShoppingChangedAsync(cancellationToken);

        return NoContent();
    }

    [HttpDelete("checked")]
    public async Task<IActionResult> ClearChecked(CancellationToken cancellationToken)
    {
        var checkedItems = await db.ShoppingItems.Where(x => x.IsChecked).ToListAsync(cancellationToken);
        if (checkedItems.Count == 0)
            return NoContent();

        db.ShoppingItems.RemoveRange(checkedItems);
        await db.SaveChangesAsync(cancellationToken);
        await notifier.NotifyShoppingChangedAsync(cancellationToken);

        return NoContent();
    }
}
