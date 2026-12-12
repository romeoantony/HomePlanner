using System.Text.Json;
using HomePlanner.Api.Contracts;
using HomePlanner.Api.Domain.Entities;
using HomePlanner.Api.Domain.Services;
using HomePlanner.Api.Hubs;
using HomePlanner.Api.Infrastructure.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace HomePlanner.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public sealed class MealsController(AppDbContext db, PlannerSyncNotifier notifier) : ControllerBase
{
    private static readonly JsonSerializerOptions IngredientJsonOptions = new(JsonSerializerDefaults.Web);

    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<MealPlanEntryDto>>> GetRange(
        [FromQuery] DateOnly? start,
        [FromQuery] int days = 7,
        CancellationToken cancellationToken = default)
    {
        var startDate = start ?? DateOnly.FromDateTime(DateTime.Now);
        var window = Math.Clamp(days, 1, 31);
        var endDate = startDate.AddDays(window - 1);

        var meals = await db.MealPlans
            .AsNoTracking()
            .Include(m => m.AssignedMember)
            .Where(m => m.Date >= startDate && m.Date <= endDate)
            .OrderBy(m => m.Date)
            .ThenBy(m => m.MealSlot)
            .ToListAsync(cancellationToken);

        return Ok(meals.Select(m => m.ToDto()).ToList());
    }

    [HttpPut]
    public async Task<ActionResult<MealPlanEntryDto>> Upsert(
        [FromBody] UpsertMealPlanRequest request,
        CancellationToken cancellationToken)
    {
        if (request.AssignedMemberId.HasValue &&
            !await db.Members.AnyAsync(m => m.Id == request.AssignedMemberId.Value, cancellationToken))
        {
            return BadRequest(new { error = "Selected household member was not found." });
        }

        var cleanIngredients = (request.Ingredients ?? [])
            .Where(i => !string.IsNullOrWhiteSpace(i.Name))
            .Select(i => new MealIngredientDto(
                i.Name.Trim(),
                string.IsNullOrWhiteSpace(i.Quantity) ? null : i.Quantity.Trim(),
                string.IsNullOrWhiteSpace(i.AisleOrCategory) ? "Groceries" : i.AisleOrCategory.Trim()))
            .ToList();

        var existing = await db.MealPlans
            .Include(m => m.AssignedMember)
            .FirstOrDefaultAsync(m => m.Date == request.Date && m.MealSlot == request.MealSlot, cancellationToken);

        if (existing is null)
        {
            existing = new MealPlanEntry
            {
                Date = request.Date,
                MealSlot = request.MealSlot
            };
            db.MealPlans.Add(existing);
        }

        existing.Title = request.Title.Trim();
        existing.Notes = string.IsNullOrWhiteSpace(request.Notes) ? null : request.Notes.Trim();
        existing.IngredientsJson = JsonSerializer.Serialize(cleanIngredients, IngredientJsonOptions);
        existing.AssignedMemberId = request.AssignedMemberId;
        existing.LastSentToShoppingAtUtc = null;
        existing.UpdatedAtUtc = DateTimeOffset.UtcNow;

        await db.SaveChangesAsync(cancellationToken);
        await db.Entry(existing).Reference(m => m.AssignedMember).LoadAsync(cancellationToken);
        await notifier.NotifyMealsChangedAsync(cancellationToken);

        return Ok(existing.ToDto());
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(Guid id, CancellationToken cancellationToken)
    {
        var meal = await db.MealPlans.FirstOrDefaultAsync(m => m.Id == id, cancellationToken);
        if (meal is null)
            return NotFound();

        db.MealPlans.Remove(meal);
        await db.SaveChangesAsync(cancellationToken);
        await notifier.NotifyMealsChangedAsync(cancellationToken);

        return NoContent();
    }

    [HttpPost("{id:guid}/send-to-shopping")]
    public async Task<ActionResult<SendToShoppingResultDto>> SendToShopping(
        Guid id,
        [FromQuery] Guid? memberId = null,
        CancellationToken cancellationToken = default)
    {
        var meal = await db.MealPlans.FirstOrDefaultAsync(m => m.Id == id, cancellationToken);
        if (meal is null)
            return NotFound();

        var ingredients = meal.ToDto().Ingredients;
        if (ingredients.Count == 0)
            return BadRequest(new { error = "This meal has no ingredients to add." });

        var result = await MergeIngredientsToShoppingAsync(
            [meal],
            memberId,
            cancellationToken);

        return Ok(result);
    }

    [HttpPost("send-week-to-shopping")]
    public async Task<ActionResult<SendToShoppingResultDto>> SendWeekToShopping(
        [FromQuery] DateOnly? start,
        [FromQuery] int days = 7,
        [FromQuery] Guid? memberId = null,
        [FromQuery] bool includeAlreadySent = false,
        CancellationToken cancellationToken = default)
    {
        var startDate = start ?? DateOnly.FromDateTime(DateTime.Now);
        var window = Math.Clamp(days, 1, 31);
        var endDate = startDate.AddDays(window - 1);

        var mealsQuery = db.MealPlans
            .Where(m => m.Date >= startDate && m.Date <= endDate);

        if (!includeAlreadySent)
            mealsQuery = mealsQuery.Where(m => m.LastSentToShoppingAtUtc == null);

        var meals = await mealsQuery.ToListAsync(cancellationToken);
        var mealsWithIngredients = meals
            .Where(m => m.ToDto().Ingredients.Count > 0)
            .ToList();

        if (mealsWithIngredients.Count == 0)
        {
            var totalUnchecked = await db.ShoppingItems.CountAsync(x => !x.IsChecked, cancellationToken);
            return Ok(new SendToShoppingResultDto(0, 0, totalUnchecked, []));
        }

        var result = await MergeIngredientsToShoppingAsync(mealsWithIngredients, memberId, cancellationToken);
        return Ok(result);
    }

    private async Task<SendToShoppingResultDto> MergeIngredientsToShoppingAsync(
        IReadOnlyList<MealPlanEntry> meals,
        Guid? memberId,
        CancellationToken cancellationToken)
    {
        var addedCount = 0;
        var updatedCount = 0;
        var touchedItems = new List<ShoppingItem>();
        var now = DateTimeOffset.UtcNow;

        foreach (var meal in meals)
        {
            var ingredients = meal.ToDto().Ingredients;
            foreach (var ing in ingredients)
            {
                var upsert = await ShoppingMergeHelper.AddOrMergeUncheckedAsync(
                    db,
                    ing.Name,
                    ing.Quantity,
                    ing.AisleOrCategory,
                    memberId ?? meal.AssignedMemberId,
                    cancellationToken);

                if (upsert.WasUpdated)
                    updatedCount++;
                else
                    addedCount++;

                if (!touchedItems.Contains(upsert.Item))
                    touchedItems.Add(upsert.Item);
            }

            meal.LastSentToShoppingAtUtc = now;
        }

        await db.SaveChangesAsync(cancellationToken);
        foreach (var item in touchedItems)
            await db.Entry(item).Reference(x => x.AddedByMember).LoadAsync(cancellationToken);

        var totalUnchecked = await db.ShoppingItems.CountAsync(x => !x.IsChecked, cancellationToken);

        await Task.WhenAll(
            notifier.NotifyShoppingChangedAsync(cancellationToken),
            notifier.NotifyMealsChangedAsync(cancellationToken));

        return new SendToShoppingResultDto(
            addedCount,
            updatedCount,
            totalUnchecked,
            touchedItems.Select(x => x.ToDto()).ToList());
    }
}
