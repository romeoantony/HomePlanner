namespace HomePlanner.Api.Domain.Entities;

public sealed class TaskCompletion
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TaskItemId { get; set; }
    public TaskItem TaskItem { get; set; } = null!;

    public Guid? CompletedByMemberId { get; set; }
    public HouseholdMember? CompletedByMember { get; set; }

    public DateOnly? ScheduledDate { get; set; }
    public DateOnly CompletedDate { get; set; }
    public DateTimeOffset CompletedAtUtc { get; set; } = DateTimeOffset.UtcNow;
    public bool IsSkipped { get; set; }
    public string? Notes { get; set; }
}
