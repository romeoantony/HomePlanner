namespace HomePlanner.Api.Domain.Entities;

public sealed class HouseholdSettings
{
    public int Id { get; set; } = 1;
    public string HouseholdName { get; set; } = "Our Home";
    public bool IsPinEnabled { get; set; }
    public string? PinHash { get; set; }
    public string? PinSalt { get; set; }
    public string SigningSecret { get; set; } = string.Empty;
    public DateTimeOffset UpdatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}
