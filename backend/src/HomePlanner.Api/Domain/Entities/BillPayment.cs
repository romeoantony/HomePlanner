namespace HomePlanner.Api.Domain.Entities;

public sealed class BillPayment
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid BillReminderId { get; set; }
    public BillReminder BillReminder { get; set; } = null!;
    public Guid? PaidByMemberId { get; set; }
    public HouseholdMember? PaidByMember { get; set; }
    public decimal? PaidAmount { get; set; }
    public DateOnly DueDateForCycle { get; set; }
    public DateOnly PaidDate { get; set; }
    public DateTimeOffset PaidAtUtc { get; set; } = DateTimeOffset.UtcNow;
    public string? Notes { get; set; }
}
