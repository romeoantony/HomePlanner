using System.ComponentModel.DataAnnotations;
using HomePlanner.Api.Domain;

namespace HomePlanner.Api.Contracts;

public sealed record AuthStatusDto(string HouseholdName, bool IsPinEnabled, bool IsUnlocked);

public sealed record UnlockRequest([Required, MinLength(4), MaxLength(12)] string Pin);

public sealed record UnlockResponseDto(string Token, AuthStatusDto Status);

public sealed record UpdateHouseholdSettingsRequest(
    [MaxLength(80)] string? HouseholdName,
    bool? EnablePin,
    [MinLength(4), MaxLength(12)] string? NewPin,
    string? CurrentPin);

public sealed record MemberDto(
    Guid Id,
    string Name,
    string ColorHex,
    string AvatarEmoji,
    int SortOrder,
    bool IsArchived);

public sealed record UpsertMemberRequest(
    [Required, MinLength(1), MaxLength(60)] string Name,
    [MaxLength(16)] string? ColorHex,
    [MaxLength(16)] string? AvatarEmoji,
    int? SortOrder,
    bool? IsArchived);

public sealed record CategoryDto(
    Guid Id,
    string Name,
    string ColorHex,
    string Icon,
    int SortOrder);

public sealed record UpsertCategoryRequest(
    [Required, MinLength(1), MaxLength(60)] string Name,
    [MaxLength(16)] string? ColorHex,
    [MaxLength(40)] string? Icon,
    int? SortOrder);

public sealed record TaskDto(
    Guid Id,
    string Title,
    string? Notes,
    DateOnly? DueDate,
    TimeOnly? DueTime,
    TimeOfDaySlot TimeOfDay,
    TaskPriority Priority,
    RecurrenceMode RecurrenceMode,
    RecurrenceFrequency RecurrenceFrequency,
    int RecurrenceInterval,
    IReadOnlyList<int> RecurrenceDays,
    int? RecurrenceDayOfMonth,
    bool IsCompleted,
    DateTimeOffset? CompletedAtUtc,
    Guid? AssignedMemberId,
    string? AssignedMemberName,
    string? AssignedMemberColorHex,
    string? AssignedMemberEmoji,
    Guid? CategoryId,
    string? CategoryName,
    string? CategoryColorHex,
    string? CategoryIcon,
    DateTimeOffset CreatedAtUtc,
    DateTimeOffset UpdatedAtUtc);

public sealed record UpsertTaskRequest(
    [Required, MinLength(1), MaxLength(200)] string Title,
    [MaxLength(2000)] string? Notes,
    DateOnly? DueDate,
    TimeOnly? DueTime,
    TimeOfDaySlot TimeOfDay,
    TaskPriority Priority,
    RecurrenceMode RecurrenceMode,
    RecurrenceFrequency RecurrenceFrequency,
    [Range(1, 365)] int RecurrenceInterval,
    IReadOnlyList<int>? RecurrenceDays,
    [Range(1, 31)] int? RecurrenceDayOfMonth,
    Guid? AssignedMemberId,
    Guid? CategoryId);

public sealed record CompleteTaskRequest(
    Guid? MemberId,
    DateOnly? ActionDate,
    [MaxLength(500)] string? Notes);

public sealed record TaskActionResultDto(
    TaskDto Task,
    Guid? CompletionId);

public sealed record TodayPlannerDto(
    DateOnly Today,
    IReadOnlyList<TaskDto> Overdue,
    IReadOnlyList<TaskDto> TodayTasks,
    int CompletedTodayCount);

public sealed record UpcomingItemDto(
    TaskDto Task,
    DateOnly OccurrenceDate,
    bool IsProjectedOccurrence);

public sealed record UpcomingDayDto(
    DateOnly Date,
    IReadOnlyList<UpcomingItemDto> Items);

public sealed record TaskCompletionDto(
    Guid Id,
    Guid TaskItemId,
    string TaskTitle,
    string? CategoryName,
    string? CategoryColorHex,
    Guid? CompletedByMemberId,
    string? CompletedByMemberName,
    string? CompletedByAvatarEmoji,
    DateOnly? ScheduledDate,
    DateOnly CompletedDate,
    DateTimeOffset CompletedAtUtc,
    bool IsSkipped,
    string? Notes);

public sealed record MemberStatDto(
    Guid? MemberId,
    string MemberName,
    string AvatarEmoji,
    string ColorHex,
    int CompletedCount);

public sealed record RoutineStatDto(
    Guid TaskId,
    string Title,
    int CompletedCount,
    int SkippedCount,
    DateOnly? LastCompletedDate);

public sealed record HistoryStatsDto(
    int CompletedThisWeek,
    int SkippedThisWeek,
    int ActiveTasksCount,
    int OverdueCount,
    IReadOnlyList<MemberStatDto> MemberBreakdown,
    IReadOnlyList<RoutineStatDto> RoutineBreakdown);

public sealed record ShoppingItemDto(
    Guid Id,
    string Name,
    string? Quantity,
    string AisleOrCategory,
    bool IsChecked,
    Guid? AddedByMemberId,
    string? AddedByMemberName,
    string? AddedByMemberEmoji,
    DateTimeOffset? CheckedAtUtc,
    DateTimeOffset CreatedAtUtc);

public sealed record UpsertShoppingItemRequest(
    [Required, MinLength(1), MaxLength(120)] string Name,
    [MaxLength(40)] string? Quantity,
    [MaxLength(40)] string? AisleOrCategory,
    Guid? AddedByMemberId);

public sealed record HomeNoteDto(
    Guid Id,
    string Title,
    string Content,
    string? BookmarkUrl,
    string? Tag,
    bool IsPinned,
    Guid? UpdatedByMemberId,
    string? UpdatedByMemberName,
    string? UpdatedByMemberEmoji,
    DateTimeOffset CreatedAtUtc,
    DateTimeOffset UpdatedAtUtc);

public sealed record UpsertHomeNoteRequest(
    [Required, MinLength(1), MaxLength(120)] string Title,
    [MaxLength(4000)] string Content,
    [MaxLength(500)] string? BookmarkUrl,
    [MaxLength(40)] string? Tag,
    bool IsPinned,
    Guid? UpdatedByMemberId);

public sealed record BillReminderDto(
    Guid Id,
    string Title,
    string? VendorOrNotes,
    decimal? Amount,
    string CurrencySymbol,
    BillFrequency Frequency,
    int Interval,
    DateOnly NextDueDate,
    bool AutoPay,
    bool IsArchived,
    Guid? AssignedMemberId,
    string? AssignedMemberName,
    string? AssignedMemberEmoji,
    DateTimeOffset CreatedAtUtc,
    DateTimeOffset UpdatedAtUtc);

public sealed record UpsertBillReminderRequest(
    [Required, MinLength(1), MaxLength(120)] string Title,
    [MaxLength(500)] string? VendorOrNotes,
    [Range(0, 1_000_000_000)] decimal? Amount,
    [MaxLength(8)] string? CurrencySymbol,
    BillFrequency Frequency,
    [Range(1, 120)] int Interval,
    DateOnly NextDueDate,
    bool AutoPay,
    Guid? AssignedMemberId);

public sealed record PayBillRequest(
    Guid? MemberId,
    DateOnly? PaidDate,
    [Range(0, 1_000_000_000)] decimal? PaidAmount,
    [MaxLength(300)] string? Notes);

public sealed record BillPaymentDto(
    Guid Id,
    Guid BillReminderId,
    string BillTitle,
    string CurrencySymbol,
    decimal? PaidAmount,
    DateOnly DueDateForCycle,
    DateOnly PaidDate,
    DateTimeOffset PaidAtUtc,
    Guid? PaidByMemberId,
    string? PaidByMemberName,
    string? PaidByMemberEmoji,
    string? Notes);

public sealed record PayBillResultDto(
    BillReminderDto Bill,
    BillPaymentDto Payment);

public sealed record BillsOverviewDto(
    IReadOnlyList<BillReminderDto> Bills,
    IReadOnlyList<BillPaymentDto> RecentPayments);

public sealed record HouseholdBackupDto(
    DateTimeOffset ExportedAtUtc,
    string HouseholdName,
    IReadOnlyList<MemberDto> Members,
    IReadOnlyList<CategoryDto> Categories,
    IReadOnlyList<TaskDto> Tasks,
    IReadOnlyList<TaskCompletionDto> Completions,
    IReadOnlyList<ShoppingItemDto> ShoppingItems,
    IReadOnlyList<HomeNoteDto> Notes,
    IReadOnlyList<BillReminderDto> Bills,
    IReadOnlyList<BillPaymentDto> BillPayments);
