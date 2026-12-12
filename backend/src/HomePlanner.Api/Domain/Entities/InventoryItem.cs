namespace HomePlanner.Api.Domain.Entities;

public sealed class InventoryItem
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Name { get; set; } = string.Empty;
    public string RoomOrLocation { get; set; } = "Kitchen";
    public string? BrandModel { get; set; }
    public string? SerialNumber { get; set; }
    public DateOnly? PurchaseDate { get; set; }
    public DateOnly? WarrantyExpiresOn { get; set; }
    public DateOnly? NextMaintenanceDate { get; set; }
    public int? MaintenanceIntervalMonths { get; set; }
    public string? Notes { get; set; }
    public DateTimeOffset CreatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset UpdatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}
