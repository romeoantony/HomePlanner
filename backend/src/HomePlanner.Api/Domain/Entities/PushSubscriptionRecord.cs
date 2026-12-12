namespace HomePlanner.Api.Domain.Entities;

public sealed class PushSubscriptionRecord
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid? MemberId { get; set; }
    public HouseholdMember? Member { get; set; }
    public string Endpoint { get; set; } = string.Empty;
    public string P256dh { get; set; } = string.Empty;
    public string Auth { get; set; } = string.Empty;
    public string? UserAgent { get; set; }
    public DateTimeOffset CreatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}
