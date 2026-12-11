namespace HomePlanner.Api.Domain.Entities;

public sealed class BillReminder
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Title { get; set; } = string.Empty;
    public string? VendorOrNotes { get; set; }
    public decimal? Amount { get; set; }
    public string CurrencySymbol { get; set; } = "$";
    public BillFrequency Frequency { get; set; } = BillFrequency.Monthly;
    public int Interval { get; set; } = 1;
    public DateOnly NextDueDate { get; set; }
    public bool AutoPay { get; set; }
    public bool IsArchived { get; set; }
    public Guid? AssignedMemberId { get; set; }
    public HouseholdMember? AssignedMember { get; set; }
    public DateTimeOffset CreatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset UpdatedAtUtc { get; set; } = DateTimeOffset.UtcNow;

    public ICollection<BillPayment> Payments { get; set; } = [];
}
