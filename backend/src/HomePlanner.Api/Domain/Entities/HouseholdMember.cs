namespace HomePlanner.Api.Domain.Entities;

public sealed class HouseholdMember
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Name { get; set; } = string.Empty;
    public string ColorHex { get; set; } = "#2563EB";
    public string AvatarEmoji { get; set; } = "🏠";
    public int SortOrder { get; set; }
    public bool IsArchived { get; set; }
    public DateTimeOffset CreatedAtUtc { get; set; } = DateTimeOffset.UtcNow;

    public ICollection<TaskItem> AssignedTasks { get; set; } = [];
    public ICollection<TaskCompletion> Completions { get; set; } = [];
}
