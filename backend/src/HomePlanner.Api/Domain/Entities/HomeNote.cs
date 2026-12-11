namespace HomePlanner.Api.Domain.Entities;

public sealed class HomeNote
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Title { get; set; } = string.Empty;
    public string Content { get; set; } = string.Empty;
    public string? BookmarkUrl { get; set; }
    public string? Tag { get; set; }
    public bool IsPinned { get; set; }
    public Guid? UpdatedByMemberId { get; set; }
    public HouseholdMember? UpdatedByMember { get; set; }
    public DateTimeOffset CreatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset UpdatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}
