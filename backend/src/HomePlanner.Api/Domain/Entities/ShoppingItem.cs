namespace HomePlanner.Api.Domain.Entities;

public sealed class ShoppingItem
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Name { get; set; } = string.Empty;
    public string? Quantity { get; set; }
    public string AisleOrCategory { get; set; } = "Groceries";
    public bool IsChecked { get; set; }
    public Guid? AddedByMemberId { get; set; }
    public HouseholdMember? AddedByMember { get; set; }
    public DateTimeOffset? CheckedAtUtc { get; set; }
    public DateTimeOffset CreatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}
