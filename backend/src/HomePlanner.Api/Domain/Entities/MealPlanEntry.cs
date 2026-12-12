namespace HomePlanner.Api.Domain.Entities;

public sealed class MealPlanEntry
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public DateOnly Date { get; set; }
    public MealSlot MealSlot { get; set; } = MealSlot.Dinner;
    public string Title { get; set; } = string.Empty;
    public string? Notes { get; set; }
    public string? IngredientsJson { get; set; }
    public Guid? AssignedMemberId { get; set; }
    public HouseholdMember? AssignedMember { get; set; }
    public DateTimeOffset? LastSentToShoppingAtUtc { get; set; }
    public DateTimeOffset UpdatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}
