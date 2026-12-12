namespace HomePlanner.Api.Domain.Entities;

public sealed class HouseholdSettings
{
    public int Id { get; set; } = 1;
    public string HouseholdName { get; set; } = "Our Home";
    public bool IsPinEnabled { get; set; }
    public string? PinHash { get; set; }
    public string? PinSalt { get; set; }
    public string SigningSecret { get; set; } = string.Empty;
    public string? VapidPublicKey { get; set; }
    public string? VapidPrivateKey { get; set; }
    public int? MorningDigestHour { get; set; } = 8;
    public DateOnly? LastMorningDigestDate { get; set; }
    public DateTimeOffset UpdatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}
