namespace HomePlanner.Api.Domain.Entities;

public sealed class TaskItem
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Title { get; set; } = string.Empty;
    public string? Notes { get; set; }
    public DateOnly? DueDate { get; set; }
    public TimeOnly? DueTime { get; set; }
    public TimeOfDaySlot TimeOfDay { get; set; } = TimeOfDaySlot.Anytime;
    public TaskPriority Priority { get; set; } = TaskPriority.Medium;

    public RecurrenceMode RecurrenceMode { get; set; } = RecurrenceMode.None;
    public RecurrenceFrequency RecurrenceFrequency { get; set; } = RecurrenceFrequency.Daily;
    public int RecurrenceInterval { get; set; } = 1;
    public string? RecurrenceDaysCsv { get; set; }
    public int? RecurrenceDayOfMonth { get; set; }

    public bool IsCompleted { get; set; }
    public DateTimeOffset? CompletedAtUtc { get; set; }
    public DateOnly? LastNotifiedDate { get; set; }
    public TimeOnly? LastNotifiedTime { get; set; }

    public Guid? AssignedMemberId { get; set; }
    public HouseholdMember? AssignedMember { get; set; }

    public Guid? CategoryId { get; set; }
    public Category? Category { get; set; }

    public DateTimeOffset CreatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset UpdatedAtUtc { get; set; } = DateTimeOffset.UtcNow;

    public ICollection<TaskCompletion> Completions { get; set; } = [];
    public ICollection<TaskSubtask> Subtasks { get; set; } = [];
}
